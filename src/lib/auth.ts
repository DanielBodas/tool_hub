import { NextAuthOptions, DefaultSession } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { authSecret, isPreview, previewCodeEnabled, principalFor, normalizeEmail, PREVIEW_IDENTITY, sameText } from "./access-policy";

declare module "next-auth" {
  interface Session { user: { role?: string; identity?: string } & DefaultSession["user"]; }
}
declare module "next-auth/jwt" {
  interface JWT { identity?: "google" | "preview"; }
}
if (isPreview() && process.env.VERCEL_URL) process.env.NEXTAUTH_URL = "https://" + process.env.VERCEL_URL;

export const authOptions: NextAuthOptions = {
  secret: authSecret(),
  session: { strategy: "jwt", maxAge: isPreview() ? 24 * 60 * 60 : 30 * 24 * 60 * 60 },
  providers: [
    ...(!isPreview() ? [GoogleProvider({ clientId: process.env.GOOGLE_CLIENT_ID || "placeholder", clientSecret: process.env.GOOGLE_CLIENT_SECRET || "placeholder" })] : []),
    ...(previewCodeEnabled() ? [CredentialsProvider({
      name: "Código de validación",
      credentials: { code: { label: "Código", type: "password" } },
      async authorize(credentials) {
        const code = credentials?.code;
        const expected = process.env.TOOLHUB_PREVIEW_CODE;
        if (!previewCodeEnabled() || !expected || typeof code !== "string" || code.length > 256 || !sameText(code, expected)) return null;
        return { id: "preview-admin", name: "Administrador de pruebas", email: PREVIEW_IDENTITY };
      },
    })] : []),
  ],
  pages: { signIn: "/login" },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "google") return (profile as { email_verified?: boolean } | undefined)?.email_verified === true;
      return account?.provider === "credentials" && previewCodeEnabled();
    },
    async jwt({ token, account, profile }) {
      if (account) {
        token.identity = account.provider === "google" && (profile as { email_verified?: boolean } | undefined)?.email_verified === true
          ? "google" : account.provider === "credentials" && previewCodeEnabled() ? "preview" : undefined;
        token.email = normalizeEmail(token.email);
      }
      return token;
    },
    async session({ session, token }) {
      const principal = principalFor(token.identity, token.email);
      if (session.user) {
        session.user.identity = principal ? token.identity : undefined;
        session.user.role = principal ? (principal.admin ? "admin" : "user") : undefined;
        if (!principal) session.user.email = null;
      }
      return session;
    },
  },
};
