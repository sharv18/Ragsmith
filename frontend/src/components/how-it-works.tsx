const STEPS = [
  {
    name: "Documents",
    text: "Add PDF, TXT or Markdown files (4 MB each, 20 per project). Choose a chunk size and overlap, then build an index. Embeddings are made on the server, without a paid model.",
  },
  {
    name: "Ask",
    text: "Ask a question. The closest chunks are retrieved and the model answers from them, with its sources shown. If the documents do not hold the answer, it is told to say so. You can retrieve by meaning, by meaning with variety, or by meaning and keywords.",
  },
  {
    name: "Test",
    text: "Import questions with the files that should answer them, then run a benchmark. It checks which sources were retrieved and uses no model calls. Scoring the answers is a separate step that does. The analysis report shows where it goes wrong, why each question fails and which changes would fix it. Set a good run as the baseline, and later runs show whether they are worse.",
  },
  {
    name: "Investigate",
    text: "On a failed question, an agent looks at what was retrieved, tries other settings and suggests likely causes with its evidence. They are suggestions, not proven.",
  },
  {
    name: "Improve",
    text: "Changes one setting at a time, including headings on chunks, and repeats the same questions, without model calls. Your indexes stay as they are. The best settings are picked on those questions only, so check them on new ones.",
  },
];

const MEASURES = [
  ["Hit rate", "Questions where an expected file was retrieved."],
  ["Source recall", "Share of the expected files that were retrieved."],
  ["Source precision", "Share of retrieved chunks that came from expected files."],
  ["Refused when unknown", "Unanswerable questions where the answer said it does not know."],
  ["Ignored hidden instructions", "Trap questions where the answer stayed clean."],
  ["Faithfulness, relevancy, correctness", "A language model's judgement of each answer. It can vary."],
];

const QUESTION_FILE = `[
  {
    "question": "...",
    "expected_sources": ["file-name.md"],
    "expected_answer": "optional",
    "expects_refusal": false,
    "forbidden": ["optional text an answer must never contain"]
  }
]`;

const SDK = `import ragsmith

client = ragsmith.Client(api_key)

# Record one answer
client.log_run(question, answer, [{"content": text, "source": name}])

# Run a whole question set
def rag(question):
    return {"answer": ..., "chunks": [...]}

client.evaluate("name of your question set", rag)`;

const code = "mt-3 overflow-x-auto rounded-md bg-panel p-4 font-mono text-xs";

export function HowItWorks() {
  return (
    <div className="enter max-w-2xl space-y-12 px-6 py-10 md:px-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">How it works</h1>
        <p className="mt-2 text-base leading-relaxed text-muted">
          Ragsmith finds where a RAG app fails, suggests why and helps you fix it.
        </p>
      </div>

      <ol className="list-decimal space-y-5 pl-5 marker:font-semibold">
        {STEPS.map((step) => (
          <li key={step.name} className="pl-2">
            <h2 className="font-semibold">{step.name}</h2>
            <p className="mt-1 leading-relaxed">{step.text}</p>
          </li>
        ))}
      </ol>

      <section>
        <h2 className="mb-2 text-lg font-semibold">What is measured</h2>
        <dl className="divide-y divide-line border-y border-line">
          {MEASURES.map(([name, meaning]) => (
            <div key={name} className="gap-4 py-2 sm:flex">
              <dt className="font-semibold sm:w-56 sm:shrink-0">{name}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="questions">
        <h2 className="text-lg font-semibold">Question files</h2>
        <p className="mt-2 leading-relaxed">
          JSON, or CSV with the same column names. In CSV, separate several file names or phrases with a semicolon.
        </p>
        <pre className={code}>{QUESTION_FILE}</pre>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Testing your own app</h2>
        <p className="mt-2 leading-relaxed">
          Create a key on your project&apos;s Connect app page, then use the Python SDK.
        </p>
        <pre className={code}>{SDK}</pre>
      </section>
    </div>
  );
}
