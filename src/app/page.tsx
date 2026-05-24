"use client";

import { useState } from "react";

interface TxFacts {
  hash: string;
  chain: string;
  status: string;
  blockNumber: string;
  from: string;
  to: string | null;
  value: string;
  gasUsed: string;
  effectiveGasPrice: string;
  totalFeeEth: string;
  type: string;
  nonce: number;
  inputDataLen: number;
  inputPreview: string;
  logsCount: number;
  isContractCall: boolean;
}

interface Explanation {
  what: string;
  why: string;
  gas_summary: string;
  risk: string;
  decoded: { method: string | null; selector: string | null; contract: string };
}

interface Validation {
  explanation_consistent: boolean | null;
  risk_assessment_accurate: boolean | null;
  notes: string;
}

const SAMPLES = [
  { label: "WETH wrap (Base)", hash: "0x9c5f1b9c8b9b6e7c5e3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a3a", chain: "base" },
  { label: "Vitalik tx (ETH)", hash: "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060", chain: "ethereum" },
];

const CHAINS = [
  { id: "ethereum", name: "Ethereum" },
  { id: "base", name: "Base" },
  { id: "arbitrum", name: "Arbitrum" },
  { id: "optimism", name: "Optimism" },
  { id: "polygon", name: "Polygon" },
];

export default function Home() {
  const [hash, setHash] = useState("");
  const [chain, setChain] = useState("ethereum");
  const [demo, setDemo] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facts, setFacts] = useState<TxFacts | null>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [models, setModels] = useState<{ explainer: string; validator: string } | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);

  async function trace() {
    if (!hash.trim()) {
      setError("Paste a transaction hash first.");
      return;
    }
    setLoading(true);
    setError(null);
    setFacts(null);
    setExplanation(null);
    setValidation(null);
    try {
      const r = await fetch("/api/trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hash: hash.trim(), chain, demo }),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || "Failed");
      } else {
        setFacts(d.facts);
        setExplanation(d.explanation);
        setValidation(d.validation);
        setModels(d.models);
        setElapsed(d.elapsedMs);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="wrap">
      <div className="brand">
        <h1>MiMo Trace</h1>
        <span className="v">v0.1</span>
      </div>
      <p className="tagline">
        Paste any onchain transaction hash. <span className="hl">MiMo</span> explains what
        happened, decodes the call, and breaks down gas burn.{" "}
        <span className="hl">Claude</span> double-checks the explanation against the raw
        receipt to catch hallucinations.
      </p>

      <div className="input-row">
        <input
          placeholder="0x... transaction hash"
          value={hash}
          onChange={(e) => setHash(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && trace()}
          spellCheck={false}
        />
        <div className="chain-pick">
          {CHAINS.map((c) => (
            <button
              key={c.id}
              className={chain === c.id ? "on" : ""}
              onClick={() => setChain(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="opts">
        <label>
          <input
            type="checkbox"
            checked={demo}
            onChange={(e) => setDemo(e.target.checked)}
          />
          Demo mode (skip RPC + LLMs)
        </label>
        <button className="btn" onClick={trace} disabled={loading}>
          {loading ? "Tracing..." : "Trace transaction"}
        </button>
      </div>

      <div className="samples">
        <span style={{ color: "var(--text-2)", fontSize: 11, marginRight: 4 }}>Try:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.hash}
            onClick={() => {
              setHash(s.hash);
              setChain(s.chain);
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && <div className="err">{error}</div>}
      {loading && <div className="spinner">Fetching tx, asking MiMo, checking with Claude...</div>}

      {facts && explanation && (
        <div className="grid">
          <div className="panel">
            <h3>
              Plain English <span className="badge">MIMO</span>
            </h3>
            <div className="summary">
              <p>
                <span className="tag">WHAT</span>
                {explanation.what}
              </p>
              <p>
                <span className="tag">WHY</span>
                {explanation.why}
              </p>
              <p>
                <span className="tag">GAS</span>
                {explanation.gas_summary}
              </p>
              <p>
                <span className="tag">RISK</span>
                {explanation.risk}
              </p>
            </div>
          </div>

          <div className="panel">
            <h3>
              Validation <span className="badge">CLAUDE</span>
            </h3>
            <div className="kv">
              <div className="row">
                <span className="k">Consistent with facts</span>
                <span className={`v ${validation?.explanation_consistent ? "good" : "bad"}`}>
                  {validation?.explanation_consistent === null
                    ? "?"
                    : validation?.explanation_consistent
                    ? "yes"
                    : "no"}
                </span>
              </div>
              <div className="row">
                <span className="k">Risk assessment accurate</span>
                <span className={`v ${validation?.risk_assessment_accurate ? "good" : "bad"}`}>
                  {validation?.risk_assessment_accurate === null
                    ? "?"
                    : validation?.risk_assessment_accurate
                    ? "yes"
                    : "no"}
                </span>
              </div>
            </div>
            <p style={{ fontSize: 12, color: "var(--text-1)", marginTop: 12, lineHeight: 1.6 }}>
              {validation?.notes}
            </p>
          </div>

          <div className="panel">
            <h3>Decoded call</h3>
            <div className="kv">
              <div className="row">
                <span className="k">Method</span>
                <span className="v">{explanation.decoded.method ?? "(unknown)"}</span>
              </div>
              <div className="row">
                <span className="k">Selector</span>
                <span className="v">{explanation.decoded.selector ?? "(none)"}</span>
              </div>
              <div className="row">
                <span className="k">Contract type</span>
                <span className="v">{explanation.decoded.contract}</span>
              </div>
              <div className="row">
                <span className="k">Input bytes</span>
                <span className="v">{facts.inputDataLen / 2 - 1} bytes</span>
              </div>
              <div className="row">
                <span className="k">Logs emitted</span>
                <span className="v">{facts.logsCount}</span>
              </div>
            </div>
          </div>

          <div className="panel">
            <h3>Onchain facts</h3>
            <div className="kv">
              <div className="row">
                <span className="k">Status</span>
                <span className={`v ${facts.status === "success" ? "good" : facts.status === "failed" ? "bad" : ""}`}>
                  {facts.status}
                </span>
              </div>
              <div className="row">
                <span className="k">Block</span>
                <span className="v">{facts.blockNumber}</span>
              </div>
              <div className="row">
                <span className="k">From</span>
                <span className="v">{facts.from.slice(0, 10)}…{facts.from.slice(-6)}</span>
              </div>
              <div className="row">
                <span className="k">To</span>
                <span className="v">{facts.to ? `${facts.to.slice(0, 10)}…${facts.to.slice(-6)}` : "(contract creation)"}</span>
              </div>
              <div className="row">
                <span className="k">Value</span>
                <span className="v">{facts.value}</span>
              </div>
              <div className="row">
                <span className="k">Gas used</span>
                <span className="v">{Number(facts.gasUsed).toLocaleString()}</span>
              </div>
              <div className="row">
                <span className="k">Gas price</span>
                <span className="v">{facts.effectiveGasPrice}</span>
              </div>
              <div className="row">
                <span className="k">Total fee</span>
                <span className="v">{facts.totalFeeEth}</span>
              </div>
              <div className="row">
                <span className="k">Nonce</span>
                <span className="v">{facts.nonce}</span>
              </div>
              <div className="row">
                <span className="k">Type</span>
                <span className="v">{facts.type}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {models && (
        <p className="foot">
          Explainer: {models.explainer} · Validator: {models.validator} · Total: {elapsed}ms
          <br />
          Built with Next.js, viem, OpenRouter. Onchain data fetched live from public RPC.
        </p>
      )}
    </div>
  );
}
