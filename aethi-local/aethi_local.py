"""Aethi Local drafts short-video launch copy using a local Ollama model."""

import http.client
import json
import queue
import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

SCHEMA = {
    "type": "object",
    "properties": {
        "name": {"type": "string"},
        "hook": {"type": "string"},
        "copy": {"type": "string"},
        "captions": {"type": "array", "items": {
            "type": "object", "properties": {
                "start": {"type": "number"}, "end": {"type": "number"},
                "text": {"type": "string"},
            }, "required": ["start", "end", "text"],
        }},
    },
    "required": ["name", "hook", "copy", "captions"],
}


def request(path, payload=None):
    connection = http.client.HTTPConnection("127.0.0.1", 11434, timeout=180 if payload else 4)
    try:
        data = None if payload is None else json.dumps(payload).encode("utf-8")
        connection.request("POST" if payload else "GET", path, body=data,
                           headers={"Content-Type": "application/json"})
        response = connection.getresponse()
        raw = response.read(1_000_001)
        if len(raw) > 1_000_000:
            raise ValueError("The local model returned too much data.")
        result = json.loads(raw)
        if response.status != 200:
            raise ValueError(result.get("error", "Ollama could not complete the request."))
        return result
    except (OSError, http.client.HTTPException) as error:
        raise ValueError("Cannot reach Ollama at 127.0.0.1:11434. Start Ollama and refresh the model list.") from error
    finally:
        connection.close()


def installed_models():
    return sorted({item["name"] for item in request("/api/tags").get("models", [])
                   if isinstance(item.get("name"), str) and not (
                       item["name"].lower().endswith("-cloud") or item["name"].lower().endswith(":cloud")
                       or item.get("remote_model") or item.get("remote_host")
                   )})


def clean_draft(value, duration=None):
    if not isinstance(value, dict):
        raise ValueError("Aethi expected a JSON object.")
    clean = {"format": "aethexflow.launch-draft", "version": 1}
    for key, size in (("name", 80), ("hook", 65), ("copy", 3000)):
        text = value.get(key)
        if not isinstance(text, str):
            raise ValueError("The draft needs a name, hook, and posting copy.")
        clean[key] = text.strip()[:size]
    captions = value.get("captions")
    if not isinstance(captions, list):
        raise ValueError("Captions must be a list.")
    previous_end = 0
    clean["captions"] = []
    for caption in sorted(captions, key=lambda item: float(item["start"])):
        start = round(float(caption["start"]), 3)
        end = round(float(caption["end"]), 3)
        text = caption["text"].strip()
        if not text or len(text) > 220 or not 0 <= previous_end <= start < end < float("inf"):
            raise ValueError("Use readable, non-overlapping captions with valid start and end times.")
        if duration is not None and end > duration:
            raise ValueError("A caption extends beyond the clip duration. Try again or fix its time.")
        clean["captions"].append({"start": start, "end": end, "text": text})
        previous_end = end
    return clean


def generate(model, brief, duration, language):
    result = request("/api/chat", {
        "model": model, "stream": False, "format": SCHEMA,
        "options": {"temperature": 0.3, "num_predict": 1200},
        "messages": [{
            "role": "system",
            "content": (
                "Draft an honest short-video launch kit from the provided brief. "
                "Use the requested language. Return JSON with name, hook, copy, and captions. "
                "The hook must fit 65 characters. Caption times are seconds relative to the cut, "
                "ascending, non-overlapping and within the given duration. Keep caption text short. "
                "Draft on-screen copy instead of claiming you transcribed footage. "
                "Do not invent claims missing from the brief."
            ),
        }, {
            "role": "user",
            "content": f"Language: {language}\nClip duration in seconds: {duration}\nBrief or transcript:\n{brief}",
        }],
    })
    return clean_draft(json.loads(result["message"]["content"]), duration)


class Aethi(ttk.Frame):
    def __init__(self, root):
        super().__init__(root, padding=18)
        root.title("Aethi Local · AethexFlow")
        root.geometry("820x680")
        root.minsize(550, 460)
        self.pack(fill="both", expand=True)
        self.columnconfigure(0, weight=1)
        self.rowconfigure(5, weight=1)
        self.events = queue.Queue()
        self.status = tk.StringVar(value="Checking for local models…")
        ttk.Label(self, text="Aethi Local", font=("TkDefaultFont", 21, "bold")).grid(sticky="w")
        ttk.Label(self, text="Draft a launch kit from a brief or transcript. Review the result before publishing.").grid(sticky="w", pady=(0, 10))
        options = ttk.Frame(self)
        options.grid(sticky="ew", pady=(0, 8))
        self.model = ttk.Combobox(options, state="readonly", width=22)
        self.model.pack(side="left", padx=(0, 5))
        self.refresh = ttk.Button(options, text="Refresh models", command=self.models)
        self.refresh.pack(side="left", padx=(0, 13))
        ttk.Label(options, text="Seconds").pack(side="left")
        self.duration = ttk.Entry(options, width=6)
        self.duration.insert(0, "9")
        self.duration.pack(side="left", padx=(4, 12))
        ttk.Label(options, text="Language").pack(side="left")
        self.language = ttk.Entry(options, width=12)
        self.language.insert(0, "English")
        self.language.pack(side="left", padx=4)
        ttk.Label(self, text="Video brief or transcript").grid(sticky="w")
        self.brief = tk.Text(self, height=5, wrap="word", undo=True, padx=6, pady=5)
        self.brief.grid(sticky="ew", pady=(3, 9))
        self.output = tk.Text(self, wrap="word", undo=True, padx=6, pady=5)
        self.output.grid(sticky="nsew")
        actions = ttk.Frame(self)
        actions.grid(sticky="ew", pady=(9, 5))
        self.draft = ttk.Button(actions, text="Draft with Aethi", command=self.run_draft)
        self.draft.pack(side="left")
        self.save = ttk.Button(actions, text="Save Launch Draft", command=self.save_draft)
        self.save.pack(side="left", padx=7)
        ttk.Label(self, textvariable=self.status, wraplength=540).grid(sticky="w")
        root.after(90, self.consume)
        self.models()

    def background(self, operation, task):
        self.draft.state(["disabled"])
        self.refresh.state(["disabled"])
        self.save.state(["disabled"])

        def run():
            try:
                self.events.put((operation, task(), None))
            except (ValueError, OSError, KeyError, TypeError, AttributeError) as error:
                self.events.put((operation, None, str(error)))

        threading.Thread(target=run, daemon=True).start()

    def models(self):
        self.status.set("Checking for local models…")
        self.background("models", installed_models)

    def run_draft(self):
        try:
            duration = float(self.duration.get())
            if not 0.1 <= duration < float("inf"):
                raise ValueError
        except ValueError:
            messagebox.showwarning("Aethi Local", "Enter the clip length in seconds.")
            return
        brief = self.brief.get("1.0", "end-1c").strip()
        model = self.model.get()
        if not brief or not model:
            messagebox.showwarning("Aethi Local", "Choose a local model and add a brief or transcript.")
            return
        language = self.language.get().strip() or "English"
        self.status.set("Drafting on your machine…")
        self.background("draft", lambda: generate(model, brief, duration, language))

    def consume(self):
        try:
            operation, result, error = self.events.get_nowait()
        except queue.Empty:
            self.after(90, self.consume)
            return
        if error:
            self.status.set(error)
        elif operation == "models":
            current = self.model.get()
            self.model["values"] = result
            self.model.set(current if current in result else result[0] if result else "")
            self.status.set("Local model ready." if result else "No local model is installed in Ollama.")
        else:
            self.output.delete("1.0", "end")
            self.output.insert("1.0", json.dumps(result, ensure_ascii=False, indent=2))
            self.status.set("Draft ready. Edit the JSON or save it for Clip Launch Kit.")
        self.draft.state(["!disabled"] if self.model.get() else ["disabled"])
        self.refresh.state(["!disabled"])
        self.save.state(["!disabled"])
        self.after(90, self.consume)

    def save_draft(self):
        try:
            draft = clean_draft(json.loads(self.output.get("1.0", "end-1c")))
            filename = filedialog.asksaveasfilename(
                defaultextension=".json", initialfile="aethi-launch-draft.json",
                filetypes=[("Aethi launch draft", "*.json")],
            )
            if filename:
                Path(filename).write_text(json.dumps(draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                self.status.set("Saved. Open Clip Launch Kit and choose Import Aethi draft.")
        except (ValueError, KeyError, TypeError, OSError, AttributeError) as error:
            messagebox.showwarning("Could not save draft", str(error))


if __name__ == "__main__":
    window = tk.Tk()
    Aethi(window)
    window.mainloop()
