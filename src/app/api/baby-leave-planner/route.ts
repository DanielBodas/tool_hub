import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import { NextResponse } from "next/server";
import { loadAllToolEnvs } from "@/lib/env";

loadAllToolEnvs();

const FAMILY_ID = "default_family";
const DEFAULT_DB_NAME = "baby-leave-planner";

/**
 * Returns the configured MongoDB database name from the environment variable,
 * falling back to the hardcoded default "baby-leave-planner" if missing or empty.
 */
function getDbName(): string {
  const envValue = process.env.BABY_LEAVE_PLANNER_DB_NAME;
  if (envValue && envValue.trim() !== "") {
    return envValue.trim();
  }
  return DEFAULT_DB_NAME;
}

interface DBEvent {
  _id?: unknown;
  userId?: string;
  date: string;
  person: string;
  type: string;
  updatedAt?: Date;
}



export async function GET(request: Request) {
  try {
    const access = await authorizeTool("baby-leave-planner", request);
    if (!access) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await toolDatabase(access, getDbName());

    // 1. Fetch all events from the dedicated 'events' collection
    const eventsDocs = (await db
      .collection("events")
      .find({})
      .toArray()) as unknown as DBEvent[];

    const events = eventsDocs.map((doc) => ({
      date: doc.date,
      person: doc.person,
      type: doc.type,
    }));

    // 2. Fetch settings (look for document with configured balances or birthDate, or id: "admin@example.com", or default_family)
    let settingsDoc = await db.collection("settings").findOne({
      $or: [
        { balances: { $exists: true, $not: { $size: 0 } } },
        { allowances: { $exists: true, $not: { $size: 0 } } },
        { id: "admin@example.com" },
        { id: FAMILY_ID },
      ],
    });

    if (!settingsDoc) {
      settingsDoc = await db.collection("settings").findOne({}, { sort: { updatedAt: -1 } });
    }

    // Map holidays array to festivos format if holidays exists
    let festivos = Array.isArray(settingsDoc?.festivos) && settingsDoc.festivos.length > 0
      ? settingsDoc.festivos
      : [];

    if (festivos.length === 0 && Array.isArray(settingsDoc?.holidays) && settingsDoc.holidays.length > 0) {
      festivos = settingsDoc.holidays.map((h: string | { date: string; nombre?: string }) =>
        typeof h === "string" ? { date: h, nombre: "Festivo" } : { date: h.date, nombre: h.nombre || "Festivo" }
      );
    }

    // If events collection was empty but settings had legacy events, fallback gracefully
    const finalEvents =
      events.length > 0
        ? events
        : Array.isArray(settingsDoc?.events)
        ? settingsDoc.events
        : [];

    return NextResponse.json({
      birthDate: settingsDoc?.birthDate || null,
      balances: settingsDoc?.balances || [],
      festivos: festivos,
      holidays: settingsDoc?.holidays || [],
      allowances: settingsDoc?.allowances || [],
      flexibleBlocks: settingsDoc?.flexibleBlocks || [],
      events: finalEvents,
    });
  } catch (e) {
    console.error("GET baby-leave-planner error:", e);
    return NextResponse.json(
      { error: "Failed to fetch data" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorizeTool("baby-leave-planner", request);
    if (!access) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUserId = access.principal.email;

    const body = await request.json();
    const db = await toolDatabase(access, getDbName());

    // 1. Save general settings (birthDate, balances, festivos)
    const { birthDate, balances, festivos, events } = body;

    // Update all matching settings documents or upsert
    await db.collection("settings").updateMany(
      {},
      {
        $set: {
          birthDate: birthDate || null,
          balances: balances || [],
          festivos: festivos || [],
          updatedAt: new Date(),
        },
      },
    );

    // Also ensure default_family exists
    await db.collection("settings").updateOne(
      { id: FAMILY_ID },
      {
        $set: {
          id: FAMILY_ID,
          birthDate: birthDate || null,
          balances: balances || [],
          festivos: festivos || [],
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );

    // 2. Sync events in the 'events' collection
    if (Array.isArray(events)) {
      await db.collection("events").deleteMany({});

      if (events.length > 0) {
        const eventDocs = events.map((e: { date: string; person: string; type: string }) => ({
          userId: currentUserId,
          date: e.date,
          person: e.person,
          type: e.type,
          updatedAt: new Date(),
        }));

        await db.collection("events").insertMany(eventDocs);
      }
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("POST baby-leave-planner error:", e);
    return NextResponse.json({ error: "Failed to save data" }, { status: 500 });
  }
}
