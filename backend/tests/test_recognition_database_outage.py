"""Regression tests for the December 2026 outage.

The database host stopped resolving and every scan returned HTTP 500 before
the AI provider was ever called. These tests use a real refused PostgreSQL
connection, so the genuine driver error path is exercised.
"""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import auth, db as database, main
from backend.app.models import Base, RecognitionAttempt

ORIGIN = {"Origin": "https://www.elyio.co"}


def identified(artist="Leonardo da Vinci", title="Mona Lisa", confidence=0.96):
    return {
        "recognized": True, "is_artwork_photo": True, "image_quality": "good",
        "artist": artist, "title": title, "confidence": confidence,
        "confidence_artist": confidence, "confidence_title": confidence,
        "visual_clues": ["portrait"],
    }


class DatabaseOutageTests(unittest.TestCase):
    def setUp(self):
        self.dead_engine = create_engine(
            "postgresql://user:password@127.0.0.1:1/postgres", connect_args={"connect_timeout": 2}
        )
        self.live_engine = create_engine(
            "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        Base.metadata.create_all(self.live_engine)
        self.Live = sessionmaker(bind=self.live_engine)
        self.use(sessionmaker(bind=self.dead_engine))
        database.mark_database_available()
        key = patch.object(main, "OPENAI_API_KEY", "test-key")
        key.start()
        self.addCleanup(key.stop)
        self.client = TestClient(main.app, raise_server_exceptions=False)

    def tearDown(self):
        main.app.dependency_overrides.clear()
        database.mark_database_available()
        self.dead_engine.dispose()
        self.live_engine.dispose()

    def use(self, factory):
        def override_db():
            with factory() as session:
                yield session

        main.app.dependency_overrides[main.get_db] = override_db

    def scan(self, headers=None, **fields):
        return self.client.post(
            "/v1/recognize", json={"image_base64": "AA==", "locale": "en", **fields}, headers={**ORIGIN, **(headers or {})}
        )

    def test_scan_without_museum_returns_ai_result(self):
        with patch.object(main, "recognize_open", return_value=identified()):
            response = self.scan()
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual((body["status"], body["result_source"]), ("matched", "ai"))
        self.assertIsNone(body["artwork_id"])
        self.assertEqual(body["recognized_but_not_cataloged"]["title"], "Mona Lisa")
        self.assertTrue(body["recognition_request_id"].startswith("rec_"))

    def test_museum_without_bundled_catalog_gets_ai_result_and_no_foreign_candidates(self):
        with patch.object(main, "recognize_with_vision", wraps=main.recognize_with_vision) as cascade, patch.object(
            main, "recognize_open", return_value=identified()
        ):
            response = self.scan(museum_id="louvre")
        self.assertEqual(cascade.call_args.args[3], [])
        body = response.json()
        self.assertEqual((response.status_code, body["result_source"]), (200, "ai"))
        self.assertEqual(body["catalog_match_status"], "not_attempted")

    def test_bundled_museum_keeps_scoped_catalog_result(self):
        for museum_id in ("orsay", "orangerie"):
            work = next(row for row in main.DEMO_ARTWORKS if row["museum_id"] == museum_id and row["image_url"])
            with self.subTest(museum_id), patch.object(
                main, "recognize_with_vision", wraps=main.recognize_with_vision
            ) as cascade, patch.object(
                main, "recognize_open", return_value=identified(work["artist"], work["title"], 0.97)
            ), patch.object(main, "visual_verify_single_candidate", return_value={"is_match": True, "confidence": 0.97}):
                body = self.scan(museum_id=museum_id).json()
            self.assertEqual({row["museum_id"] for row in cascade.call_args.args[3]}, {museum_id})
            self.assertEqual((body["result_source"], body["artwork_id"]), ("catalog", work["id"]))

    def test_insufficient_evidence_is_still_an_honest_no_match(self):
        with patch.object(main, "recognize_open", return_value={"recognized": False, "confidence": 0.0}):
            response = self.scan()
        self.assertEqual((response.status_code, response.json()["status"]), (200, "no_match"))

    def test_every_successful_result_reaches_acquisition_exactly_once(self):
        session_id = "b1000000-0000-4000-8000-000000000001"
        unrecognized = {"recognized": False, "confidence": 0.0}
        for label, vision, expected in (("ai result", identified(), 1), ("no match", unrecognized, 0)):
            with self.subTest(label), patch.object(main, "recognize_open", return_value=vision), patch(
                "backend.app.acquisition_transport.emit_scan_success"
            ) as emit:
                body = self.scan(acquisition_session_id=session_id).json()
            self.assertEqual(emit.call_count, expected)
            if expected:
                self.assertEqual(emit.call_args.kwargs["recognition_attempt_id"], body["recognition_attempt_id"])

    def test_acquisition_failure_does_not_change_the_recognition_result(self):
        volatile = {"recognition_attempt_id", "recognition_request_id", "timings"}
        bodies = []
        for failure in (None, RuntimeError("acquisition down")):
            with patch.object(main, "recognize_open", return_value=identified()), patch(
                "backend.app.acquisition_transport.emit_scan_success", side_effect=failure
            ):
                response = self.scan(acquisition_session_id="b1000000-0000-4000-8000-000000000001")
            self.assertEqual(response.status_code, 200)
            bodies.append({key: value for key, value in response.json().items() if key not in volatile})
        self.assertEqual(bodies[0], bodies[1])

    def test_provider_failure_is_still_a_retryable_502(self):
        with patch.object(main, "recognize_open", side_effect=TimeoutError("provider timeout")):
            response = self.scan()
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.json()["detail"]["error_code"], "RECOGNITION_PROVIDER_ERROR")

    def test_other_endpoints_report_503_that_browsers_can_read(self):
        response = self.client.get("/v1/museums", headers=ORIGIN)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["detail"]["error_code"], "DATABASE_UNAVAILABLE")
        self.assertEqual(response.headers["access-control-allow-origin"], ORIGIN["Origin"])

    def test_telemetry_does_not_reconnect_for_every_stage(self):
        with patch.object(main, "recognize_open", return_value=identified()), patch.object(
            main, "record_product_event_from_server"
        ) as record:
            self.scan()
        record.assert_not_called()

    def test_scan_after_recovery_is_persisted_again(self):
        with patch.object(main, "recognize_open", return_value=identified()):
            self.assertEqual(self.scan().status_code, 200)
            self.use(self.Live)
            database.mark_database_available()
            attempt_id = "a1000000-0000-4000-8000-000000000001"
            self.assertEqual(self.scan(recognition_attempt_id=attempt_id).status_code, 200)
        with self.Live() as session:
            self.assertEqual(session.get(RecognitionAttempt, attempt_id).terminal_outcome, "ai_result")

    def test_outage_while_saving_does_not_discard_the_result(self):
        self.use(self.Live)
        original = self.Live.class_.commit
        calls = []

        def commit(session):
            calls.append(1)
            if len(calls) > 1:
                raise OperationalError("COMMIT", {}, Exception("server closed the connection"))
            return original(session)

        with patch.object(main, "recognize_open", return_value=identified()), patch.object(
            main, "_log_uncataloged_sighting"
        ), patch.object(main, "record_product_event_from_server"), patch.object(self.Live.class_, "commit", commit):
            response = self.scan()
        self.assertEqual(len(calls), 2)
        self.assertEqual((response.status_code, response.json()["result_source"]), (200, "ai"))

    def test_signed_in_visitor_scans_anonymously_when_auth_is_down(self):
        keys = SimpleNamespace(get_signing_key_from_jwt=self._raise(auth.PyJWKClientConnectionError("dns")))
        with patch.object(auth, "_get_jwks_client", return_value=keys), patch.object(
            main, "recognize_open", return_value=identified()
        ):
            response = self.scan(headers={"Authorization": "Bearer token"})
        self.assertEqual(response.status_code, 200, response.text)

    def test_checked_invalid_token_is_still_rejected(self):
        keys = SimpleNamespace(get_signing_key_from_jwt=self._raise(ValueError("bad token")))
        with patch.object(auth, "_get_jwks_client", return_value=keys):
            with self.assertRaises(HTTPException) as caught:
                auth.get_recognition_user(SimpleNamespace(credentials="token"), None)
        self.assertEqual(caught.exception.status_code, 401)

    @staticmethod
    def _raise(error):
        def call(_token):
            raise error

        return call


class ProviderRequestOptionsTests(unittest.TestCase):
    @unittest.skipIf(
        any(name in os.environ for name in ("OPENAI_RECOGNITION_MODEL", "OPENAI_VISUAL_VERIFY_MODEL", "OPENAI_INDICATIVE_VALUE_MODEL")),
        "model overridden by the environment",
    )
    def test_value_estimate_model_does_not_follow_recognition(self):
        self.assertEqual((main.RECOGNITION_MODEL, main.VISUAL_VERIFY_MODEL), ("gpt-6.2-sol", "gpt-6.2-sol"))
        self.assertEqual(main.INDICATIVE_VALUE_MODEL, "gpt-6.1-terra")

    def test_current_model_request_is_unchanged(self):
        options = {"model": "gpt-4o", "max_tokens": 50}
        self.assertEqual(main._provider_request_options(options), options)

    def test_newer_models_use_the_replacement_token_limit(self):
        with patch.object(main, "OPENAI_RECOGNITION_REASONING_EFFORT", "none"):
            translated = main._provider_request_options({"model": "gpt-6-luna", "max_tokens": 50})
        self.assertNotIn("max_tokens", translated)
        self.assertEqual(translated["max_completion_tokens"], 50)
        self.assertEqual(translated["reasoning_effort"], "none")

    def test_reasoning_gets_its_own_token_budget(self):
        with patch.object(main, "OPENAI_RECOGNITION_REASONING_EFFORT", "low"):
            translated = main._provider_request_options({"model": "gpt-6.2-sol", "max_tokens": 50})
        self.assertEqual(translated["reasoning_effort"], "low")
        self.assertEqual(translated["max_completion_tokens"], 4050)


if __name__ == "__main__":
    unittest.main()
