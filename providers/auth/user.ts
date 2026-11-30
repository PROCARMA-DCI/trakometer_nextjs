"use server";

import { decodeToken } from "@/lib/helpers";
import { getAccessToken } from "./session";

/**
 * The cookie is httpOnly, so the browser can't read it. This runs on the server,
 * decodes the token's payload and hands back only the ids the push call needs.
 */
export async function getTokenUser() {
  const token = await getAccessToken();
  const c = (token ? decodeToken(token) : null) as Record<
    string,
    unknown
  > | null;
  return {
    UserID: c?.user_id,
    RoleID: c?.user_cizacl_role_id,
    DealerID: c?.UserDealerID,
    token,
  };
}
