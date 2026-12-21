import { currentPrincipal } from "./toolAccess";
export async function readHubAccess() {
  const principal = await currentPrincipal();
  return { allowed: !!principal, principal };
}
