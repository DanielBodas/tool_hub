import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import { NextResponse } from "next/server";
import { loadAllToolEnvs } from "@/lib/env";

loadAllToolEnvs();

const TOOL_ID = "finance-tracker";
const DEFAULT_DB_NAME = "finance-tracker";
const DATA_DOC_ID = "finance_store_v1";

function getDbName(): string {
  const envValue = process.env.FINANCE_TRACKER_DB_NAME;
  if (envValue && envValue.trim() !== "") {
    return envValue.trim();
  }
  return DEFAULT_DB_NAME;
}



export async function GET(request: Request) {
  try {
    const access = await authorizeTool("finance-tracker", request);
    if (!access) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await toolDatabase(access, getDbName());

    const doc = await db.collection("data").findOne({ id: DATA_DOC_ID });

    if (!doc) {
      return NextResponse.json({
        liquidity: { totalLiquidity: 0, monthlyExpenses: 0 },
        liquidAccounts: [],
        airbusPackages: [],
        otherInvestments: [],
        settings: {
          targetInvestmentRatio: 60,
          taxRate: 19,
        },
      });
    }

    return NextResponse.json({
      liquidity: doc.liquidity || { totalLiquidity: 0, monthlyExpenses: 0 },
      liquidAccounts: doc.liquidAccounts || [],
      airbusPackages: doc.airbusPackages || [],
      otherInvestments: doc.otherInvestments || [],
      settings: doc.settings || {
        targetInvestmentRatio: 60,
        taxRate: 19,
      },
    });
  } catch (e) {
    console.error("GET /api/finance-tracker error:", e);
    return NextResponse.json(
      { error: "Failed to fetch financial data" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorizeTool("finance-tracker", request);
    if (!access) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { liquidity, liquidAccounts, airbusPackages, otherInvestments, settings } = body;

    const db = await toolDatabase(access, getDbName());

    const payload = {
      id: DATA_DOC_ID,
      liquidity: liquidity || { totalLiquidity: 0, monthlyExpenses: 0 },
      liquidAccounts: Array.isArray(liquidAccounts) ? liquidAccounts : [],
      airbusPackages: Array.isArray(airbusPackages) ? airbusPackages : [],
      otherInvestments: Array.isArray(otherInvestments) ? otherInvestments : [],
      settings: settings || { targetInvestmentRatio: 60, taxRate: 19 },
      updatedAt: new Date(),
    };

    await db.collection("data").updateOne(
      { id: DATA_DOC_ID },
      { $set: payload },
      { upsert: true }
    );

    return NextResponse.json({ success: true, payload });
  } catch (e) {
    console.error("POST /api/finance-tracker error:", e);
    return NextResponse.json(
      { error: "Failed to save financial data" },
      { status: 500 }
    );
  }
}
