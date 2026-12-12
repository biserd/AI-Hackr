from io import BytesIO
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from aihackr import AIHackr, AIHackrError


def reply(**data):
    return BytesIO(json.dumps(dict(data, success=True)).encode())


class TestClient(unittest.TestCase):
    def setUp(self):
        self.client = AIHackr("local-test-only", retries=1)
        self.job = "1234567890-abcd"

    def test_methods(self):
        url = "https://fixtures.aihackr.com/"
        with patch.object(self.client._opener, "open", side_effect=[
            reply(data={}), reply(links=[]), reply(data={}), reply(id=self.job),
            reply(next=f"/v2/crawl/{self.job}?cursor=10"), reply(next=None), reply()]) as send:
            self.client.scrape(url)
            self.client.map(url)
            self.client.extract(url, prompt="Read title")
            self.client.crawl(url)
            self.assertEqual(len(list(self.client.pages(self.job))), 2)
            self.client.cancel(self.job)
            self.assertEqual([c.args[0].get_method() for c in send.call_args_list], ["POST"]*4 + ["GET"]*2 + ["DELETE"])
            for call in send.call_args_list:
                req = call.args[0]
                self.assertTrue(req.full_url.startswith("https://aihackr.com/v2/"))
                self.assertEqual(req.get_header("Authorization"), "Bearer local-test-only")
                if req.data:
                    self.assertEqual(json.loads(req.data)["url"], url)
                    self.assertTrue(req.get_header("Idempotency-key"))

    def test_invalid(self):
        with self.assertRaises(ValueError):
            self.client.cancel("../another")
        with patch.object(self.client._opener, "open", return_value=reply(next="https://untrusted.example")):
            with self.assertRaises(AIHackrError):
                list(self.client.pages(self.job))

    @patch("time.sleep")
    def test_retry(self, sleep):
        def failure():
            return HTTPError("", 429, "", {"Retry-After": "2"}, BytesIO(b'{"error":{"code":"RATE_LIMITED"}}'))
        with patch.object(self.client._opener, "open", side_effect=[failure(), reply(), failure()]) as send:
            self.client.status(self.job)
            with self.assertRaises(AIHackrError):
                self.client.scrape("https://fixtures.aihackr.com/")
            sleep.assert_called_once_with(2)
            self.assertEqual(send.call_count, 3)


if __name__ == "__main__":
    unittest.main()
