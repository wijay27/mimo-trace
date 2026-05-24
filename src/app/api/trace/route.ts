import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http, formatEther, formatGwei, type Chain } from "viem";
import { mainnet, base, arbitrum, optimism, polygon } from "viem/chains";

export const runtime = "nodejs";
export const maxDuration = 60;

const MIMO_MODEL = process.env.MIMO_MODEL || "xiaomi/mimo-v2-flash";
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "anthropic/claude-3.5-haiku";

const CHAINS: Record<string, { chain: Chain; rpc: string; explorer: string }> = {
  ethereum: { chain: mainnet, rpc: "https://ethereum-rpc.publicnode.com", explorer: "https://etherscan.io" },
  base: { chain: base, rpc: "https://base-rpc.publicnode.com", explorer: "https://basescan.org" },
  arbitrum: { chain: arbitrum, rpc: "https://arbitrum-one-rpc.publicnode.com", explorer: "https://arbiscan.io" },
  optimism: { chain: optimism, rpc: "https://optimism-rpc.publicnode.com", explorer: "https://optimistic.etherscan.io" },
  polygon: { chain: polygon, rpc: "https://polygon-bor-rpc.publicnode.com", explorer: "https://polygonscan.com" },
};

interface TxFacts {
  hash: string;
  chain: string;
  status: "success" | "failed" | "pending";
  blockNumber: string;
  from: string;
  to: string | null;
  value: string;
  valueWei: string;
  gasUsed: string;
  gasLimit: string;
  effectiveGasPrice: string;
  totalFeeEth: string;
  type: string;
  nonce: number;
  inputDataLen: number;
  inputPreview: string;
  logsCount: number;
  contractCreated: string | null;
  isContractCall: boolean;
}

async function fetchTxFacts(hash: string, chainKey: string): Promise<TxFacts | { error: string }> {
  const cfg = CHAINS[chainKey];
  if (!cfg) return { error: `Unknown chain: ${chainKey}` };
  const client = createPublicClient({ chain: cfg.chain, transport: http(cfg.rpc) });

  const txHash = hash.startsWith("0x") ? (hash as `0x${string}`) : (`0x${hash}` as `0x${string}`);

  try {
    const [tx, receipt] = await Promise.all([
      client.getTransaction({ hash: txHash }),
      client.getTransactionReceipt({ hash: txHash }).catch(() => null),
    ]);

    if (!tx) return { error: "Transaction not found on this chain" };

    const status: "success" | "failed" | "pending" = !receipt
      ? "pending"
      : receipt.status === "success"
      ? "success"
      : "failed";

    const gasUsed = receipt?.gasUsed ?? 0n;
    const effectiveGasPrice = receipt?.effectiveGasPrice ?? tx.gasPrice ?? 0n;
    const totalFee = gasUsed * effectiveGasPrice;

    return {
      hash: tx.hash,
      chain: chainKey,
      status,
      blockNumber: tx.blockNumber?.toString() ?? "pending",
      from: tx.from,
      to: tx.to,
      value: `${formatEther(tx.value)} ETH`,
      valueWei: tx.value.toString(),
      gasUsed: gasUsed.toString(),
      gasLimit: tx.gas.toString(),
      effectiveGasPrice: `${formatGwei(effectiveGasPrice)} gwei`,
      totalFeeEth: `${formatEther(totalFee)} ETH`,
      type: tx.type,
      nonce: tx.nonce,
      inputDataLen: tx.input.length,
      inputPreview: tx.input.slice(0, 130),
      logsCount: receipt?.logs.length ?? 0,
      contractCreated: receipt?.contractAddress ?? null,
      isContractCall: tx.input !== "0x" && tx.input.length > 2,
    };
  } catch (e) {
    return { error: `RPC error: ${(e as Error).message.slice(0, 200)}` };
  }
}

async function callOpenRouter(model: string, messages: Array<{role: string; content: string}>, maxTokens = 600) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY missing");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": "https://mimo-trace.vercel.app",
      "X-Title": "MiMo Trace",
    },
    body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.2 }),
  });
  const d = await r.json();
  return d.choices?.[0]?.message?.content ?? "";
}

const DEMO_FACTS: TxFacts = {
  hash: "0xabc123...demo",
  chain: "base",
  status: "success",
  blockNumber: "18234567",
  from: "0x1954da7E6119f2c5e3349fD4d1ED76B1e3235E09",
  to: "0x4200000000000000000000000000000000000006",
  value: "0.05 ETH",
  valueWei: "50000000000000000",
  gasUsed: "47821",
  gasLimit: "60000",
  effectiveGasPrice: "0.01 gwei",
  totalFeeEth: "0.000000478 ETH",
  type: "eip1559",
  nonce: 42,
  inputDataLen: 138,
  inputPreview: "0xd0e30db0",
  logsCount: 2,
  contractCreated: null,
  isContractCall: true,
};

export async function POST(req: NextRequest) {
  const { hash, chain = "ethereum", demo = false } = await req.json();

  if (!hash || typeof hash !== "string" || !/^0x?[0-9a-fA-F]{64}$/.test(hash)) {
    return NextResponse.json({ error: "Invalid tx hash. Must be 64 hex chars (with optional 0x)." }, { status: 400 });
  }

  if (demo) {
    return NextResponse.json({
      facts: DEMO_FACTS,
      explanation: {
        what: "User wrapped 0.05 ETH into WETH on Base by calling deposit() on the canonical WETH contract.",
        why: "Common DeFi prerequisite — most DEXs and protocols on Base require WETH (ERC-20) instead of native ETH for swaps and LP positions.",
        gas_summary: "Cheap. Burned 47,821 gas at 0.01 gwei = 0.000000478 ETH. Wrap operations are tiny by design.",
        risk: "Zero. WETH is the canonical, immutable wrapper deployed by Base team. No approvals leaked.",
        decoded: { method: "deposit()", selector: "0xd0e30db0", contract: "WETH (Base)" },
      },
      validation: {
        explanation_consistent: true,
        risk_assessment_accurate: true,
        notes: "Risk classification is correct — WETH wrap on Base is canonical and reversible via withdraw(). Method decode matches selector 0xd0e30db0.",
      },
      models: { explainer: "demo", validator: "demo" },
      elapsedMs: 0,
    });
  }

  const t0 = Date.now();

  const facts = await fetchTxFacts(hash, chain);
  if ("error" in facts) {
    return NextResponse.json({ error: facts.error }, { status: 422 });
  }

  // Stage 1: MiMo explains
  const factsBlock = JSON.stringify(facts, null, 2);
  const explainPrompt = `You are explaining an onchain transaction in plain English. Use the structured facts below — never invent details.

FACTS:
${factsBlock}

Return ONLY a JSON object (no prose, no code fences) with these exact keys:
{
  "what": "1-2 sentences describing what the user did",
  "why": "1 sentence on the likely intent or use case",
  "gas_summary": "1 sentence comparing gas cost to typical txs",
  "risk": "1 sentence safety assessment based on the contract called",
  "decoded": { "method": "best guess at method name from selector or null", "selector": "first 10 chars of input or null", "contract": "what kind of contract (WETH, ERC-20, router, EOA, unknown, ...)" }
}`;

  const explainRaw = await callOpenRouter(
    MIMO_MODEL,
    [
      { role: "system", content: "You return only valid JSON. No prose, no markdown fences." },
      { role: "user", content: explainPrompt },
    ],
    700
  );

  let explanation: {
    what: string;
    why: string;
    gas_summary: string;
    risk: string;
    decoded: { method: string | null; selector: string | null; contract: string };
  };
  try {
    const cleaned = explainRaw.replace(/```json\s*|```/g, "").trim();
    explanation = JSON.parse(cleaned);
  } catch {
    return NextResponse.json({ error: "MiMo could not produce structured explanation", raw: explainRaw.slice(0, 400) }, { status: 502 });
  }

  // Stage 2: Claude validates
  const validatePrompt = `An AI explainer produced this analysis of an onchain transaction. Check it against the raw facts.

RAW FACTS:
${factsBlock}

EXPLAINER OUTPUT:
${JSON.stringify(explanation, null, 2)}

Return ONLY a JSON object (no prose, no code fences):
{
  "explanation_consistent": true | false,
  "risk_assessment_accurate": true | false,
  "notes": "1-2 sentence critique of any inaccuracy or confirmation that it checks out"
}`;

  const validateRaw = await callOpenRouter(
    CLAUDE_MODEL,
    [
      { role: "system", content: "You return only valid JSON. No prose, no markdown fences." },
      { role: "user", content: validatePrompt },
    ],
    400
  );

  let validation: any;
  try {
    const cleaned = validateRaw.replace(/```json\s*|```/g, "").trim();
    validation = JSON.parse(cleaned);
  } catch {
    validation = { explanation_consistent: null, risk_assessment_accurate: null, notes: "validator returned non-JSON: " + validateRaw.slice(0, 200) };
  }

  return NextResponse.json({
    facts,
    explanation,
    validation,
    models: { explainer: MIMO_MODEL, validator: CLAUDE_MODEL },
    elapsedMs: Date.now() - t0,
  });
}
