import httpx
import pytest

from evaluation import live_router


def test_refuses_to_score_without_a_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    with pytest.raises(SystemExit, match="OPENAI_API_KEY"):
        live_router.main()


def test_reports_which_layer_decided(monkeypatch, capsys, tmp_path):
    def fake(url, **kwargs):
        call = {"function": {"name": "compare", "arguments": "{}"}}
        return httpx.Response(200, request=httpx.Request("POST", url),
                              json={"choices": [{"message": {"tool_calls": [call]}}]})

    cases = tmp_path / "cases.txt"
    cases.write_text("# comment\nBlar opp for mye|compare\nVis alle kunder|deny\n", encoding="utf8")
    monkeypatch.setenv("OPENAI_API_KEY", "fake")
    monkeypatch.setattr(httpx, "post", fake)
    monkeypatch.setattr(live_router, "CASES", cases)
    live_router.main()
    out = capsys.readouterr().out
    assert "OpenAI: 1/1" in out and "filter: 1/1" in out
