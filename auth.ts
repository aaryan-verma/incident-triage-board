import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID || "mock-google-id",
      clientSecret: process.env.AUTH_GOOGLE_SECRET || "mock-google-secret",
    }),
    Credentials({
      id: "credentials",
      name: "Mock Developer Login",
      credentials: {
        email: { label: "Email", type: "text", placeholder: "developer@petasight.com" },
      },
      async authorize(credentials) {
        const email = credentials?.email as string;
        // Strict domain restriction to @petasight.com
        if (email && email.toLowerCase().endsWith("@petasight.com")) {
          return {
            id: "mock-dev-id",
            name: "Mock Dev User",
            email: email.toLowerCase(),
            image: "https://api.dicebear.com/7.x/bottts/svg?seed=dev",
          };
        }
        return null;
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      const email = user.email;
      if (email && email.toLowerCase().endsWith("@petasight.com")) {
        return true;
      }
      return false; // Restrict all other email domains
    },
    async jwt({ token, user }) {
      if (user) {
        token.email = user.email;
        token.name = user.name;
        token.picture = user.image;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.email = token.email as string;
        session.user.name = token.name as string;
        session.user.image = token.picture as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/", // Redirect sign-in to the home page where the landing UI is
  },
});
