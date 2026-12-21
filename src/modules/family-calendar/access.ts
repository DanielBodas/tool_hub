import { readToolContext } from "@/lib/toolAccess";
export async function familyAccess() { return !!await readToolContext("family-calendar"); }
