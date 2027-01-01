"""The story endpoint returns a complete story or a retryable error."""
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app import main


def story(**overrides):
    fields = {"hook": "She is  cheating.", "why_it_matters": "Why", "look_closer": "Look", "deeper_context": "Context"}
    return {"normal": dict(fields), "simple": dict(fields), "kids": {**fields, "try_this": "Make a poker face"}, **overrides}


class ArtworkStoryTests(unittest.TestCase):
    def setUp(self):
        main.ARTWORK_STORY_CACHE.clear()
        self.client = TestClient(main.app)
        key = patch.object(main, "OPENAI_API_KEY", "test-key")
        key.start()
        self.addCleanup(key.stop)
        self.addCleanup(main.ARTWORK_STORY_CACHE.clear)

    def ask(self, content, **fields):
        reply = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])
        payload = {"artist": "Georges de La Tour", "title": "The Cheat with the Ace of Diamonds", **fields}
        with patch.object(main, "_recognition_openai_client"), patch.object(
            main, "_openai_chat_completion_with_retries", return_value=reply
        ) as provider:
            return self.client.post("/v1/artwork-story", json=payload), provider

    def test_complete_story_is_returned_and_shared_between_photos(self):
        response, _ = self.ask(json.dumps(story()), observations=["A laptop screen"])
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["normal"]["hook"], "She is cheating.")
        self.assertEqual(response.json()["kids"]["try_this"], "Make a poker face")
        again, provider = self.ask("unused", observations=["A postcard"])
        self.assertEqual(again.status_code, 200)
        provider.assert_not_called()

    def test_each_language_gets_its_own_story(self):
        self.ask(json.dumps(story()))
        _, provider = self.ask(json.dumps(story()), locale="fr")
        self.assertIn("French", provider.call_args.kwargs["messages"][0]["content"])

    def test_same_title_without_artist_is_not_shared(self):
        self.ask(json.dumps(story()), artist=None, title="Vase", observations=["blue dragon"])
        _, provider = self.ask(json.dumps(story()), artist=None, title="Vase", observations=["black figures"])
        provider.assert_called_once()

    def test_incomplete_or_broken_story_is_a_retryable_error_and_not_cached(self):
        for content in ("not json", "[]", json.dumps(story(kids=None)), json.dumps(story(simple={"hook": "only"}))):
            response, _ = self.ask(content)
            self.assertEqual(response.status_code, 502, content)
        self.assertEqual(main.ARTWORK_STORY_CACHE, {})

    def test_photo_is_sent_to_the_model_as_an_image(self):
        _, provider = self.ask(json.dumps(story()), image_base64="AAAA")
        facts, photo = provider.call_args.kwargs["messages"][1]["content"]
        self.assertNotIn("image_base64", facts["text"])
        self.assertTrue(photo["image_url"]["url"].endswith("base64,AAAA"))
        main.ARTWORK_STORY_CACHE.clear()
        response, provider = self.ask("unused", image_base64="not base64!")
        self.assertEqual(response.status_code, 400)
        provider.assert_not_called()

    def test_oversized_input_is_rejected_before_the_provider(self):
        for fields in ({"title": "x" * 301}, {"observations": ["x" * 401]}, {"observations": ["x"] * 13}, {"locale": "ru"}):
            response, provider = self.ask("unused", **fields)
            self.assertEqual(response.status_code, 422)
            provider.assert_not_called()

    def test_value_note_hides_internal_wording(self):
        internal = "A conservative indicative band for a named French Baroque painting, without supplied artist-market context."
        self.assertEqual(main._visitor_short_reason(internal), "A rough range for works of this kind.")
        self.assertEqual(main._visitor_short_reason("His paintings rarely come to market."), "His paintings rarely come to market.")


if __name__ == "__main__":
    unittest.main()
