"""A work that was already valued gets its price back without the model."""
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import db as database, main
from backend.app.models import RememberedResult

LA_TOUR = {
    "artist": "Georges de La Tour", "title": "The Cheat with the Ace of Diamonds",
    "date": "circa 1635", "object_type": "painting", "museum": "Louvre", "movement": "Baroque",
}


def reply(band):
    content = json.dumps({"valuation_band_id": band, "confidence": "MEDIUM", "short_reason": "r", "assumptions": ["a"]})
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


class RememberedValueTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite+pysqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.sessions = sessionmaker(bind=self.engine)
        for target, value in (("OPENAI_API_KEY", "test-key"), ("SessionLocal", self.sessions), ("_remembered_table_missing", False)):
            patcher = patch.object(main, target, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.restart_server()
        main._RECENTLY_RECOGNIZED.clear()
        database.mark_database_available()
        self.addCleanup(self.restart_server)
        self.addCleanup(main._RECENTLY_RECOGNIZED.clear)
        self.addCleanup(database.mark_database_available)
        self.client = TestClient(main.app)

    @staticmethod
    def restart_server():
        main.REMEMBERED_RESULTS.clear()

    def create_table(self):
        RememberedResult.__table__.create(self.engine)

    def value(self, answer="V05", **fields):
        side = {"side_effect": answer} if isinstance(answer, Exception) else {"return_value": reply(answer)}
        with patch.object(main, "_openai_chat_completion_with_retries", **side) as provider:
            response = self.client.post("/v1/indicative-value", json={**LA_TOUR, **fields})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json(), provider.call_count

    def test_differently_worded_scan_of_the_same_work_reuses_the_price(self):
        first, calls = self.value("V05")
        self.assertEqual(calls, 1)
        for fields in (
            {"date": "c. 1635–1638", "movement": "French Baroque", "museum": None},
            {"title": "Cheat with the Ace of Diamonds", "object_type": "oil painting"},
            {"artist": "GEORGES DE LA TOUR", "title": "The cheat, with the ace of diamonds."},
        ):
            again, calls = self.value("V07", **fields)
            self.assertEqual((again, calls), (first, 0), fields)

    def test_different_works_are_never_mixed_up(self):
        self.value()
        for fields in (
            {"title": "The Cheat with the Ace of Clubs"},
            {"artist": "Caravaggio"},
            {"object_type": "pencil drawing"},
            {"existing_market_context": {"amountMillions": 4.3, "currency": "EUR"}},
        ):
            self.assertEqual(self.value(**fields)[1], 1, fields)

    def test_titles_an_artist_used_many_times_need_the_same_year(self):
        portrait = {"artist": "Vincent van Gogh", "title": "Self-Portrait"}
        self.assertEqual(self.value(**portrait, date="1887")[1], 1)
        self.assertEqual(self.value(**portrait, date="1889")[1], 1)
        self.assertEqual(self.value(**portrait, date="c. 1889")[1], 0)
        self.assertEqual(self.value(**portrait, date="late 19th century")[1], 1)
        self.assertEqual(self.value(**portrait, date="19th century")[1], 1)

    def test_unknown_artists_do_not_share_a_price(self):
        for artist in ("Unknown artist", "Workshop of Rembrandt", "佚名"):
            self.assertIsNone(main._work_identity(artist, "The Supper", "1650", "painting"), artist)
        self.assertEqual(main._work_identity("Claude Monet", "Église de Vétheuil", None, None), ["claude monet", "eglise de vetheuil", ""])
        self.assertIsNotNone(main._work_identity("齐白石", "虾", None, None))

    def test_provider_failure_is_not_remembered(self):
        context = {"existing_market_context": {"amountMillions": 4.3, "currency": "EUR", "confidence": "HIGH"}}
        self.assertTrue(self.value(TimeoutError("down"), **context)[0]["eligible"])
        self.assertEqual(self.value(**context)[1], 1)

    def test_recognized_work_survives_a_restart(self):
        self.create_table()
        main._note_recognized_work({"artist": LA_TOUR["artist"], "title": LA_TOUR["title"]})
        first, _ = self.value("V05")
        self.restart_server()
        self.assertEqual(self.value("V07"), (first, 0))

    def test_facts_invented_by_a_client_are_not_stored(self):
        self.create_table()
        self.value()
        with self.sessions() as session:
            self.assertEqual(session.query(RememberedResult).count(), 0)

    def test_old_price_is_estimated_again(self):
        self.create_table()
        main._note_recognized_work({"artist": LA_TOUR["artist"], "title": LA_TOUR["title"]})
        self.value()
        with self.sessions() as session:
            session.query(RememberedResult).one().created_at -= main.REMEMBERED_RESULT_MAX_AGE * 2
            session.commit()
        self.restart_server()
        self.assertEqual(self.value("V06")[1], 1)
        self.restart_server()
        self.assertEqual(self.value("V07")[1], 0)

    def test_missing_table_only_costs_the_second_lookup(self):
        main._note_recognized_work({"artist": LA_TOUR["artist"], "title": LA_TOUR["title"]})
        self.assertEqual(self.value()[1], 1)
        self.assertTrue(main._remembered_table_missing)
        self.assertEqual(self.value()[1], 0)
        self.assertFalse(database.database_recently_unavailable())


if __name__ == "__main__":
    unittest.main()
