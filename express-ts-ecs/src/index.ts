import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import express from "express";
import session from "express-session";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

const app = express();
const PORT = Number(process.env.PORT) || 3000;

function demoPasswordHashFromEnv(raw: string | undefined): string {
  const secret = raw?.trim() ?? "";
  if (!secret) {
    return bcrypt.hashSync("demo1234", 10);
  }
  if (secret.startsWith("$2a$") || secret.startsWith("$2b$") || secret.startsWith("$2y$")) {
    return secret;
  }
  return bcrypt.hashSync(secret, 10);
}


const DEMO_USER = {
  email: (process.env.EMAIL?.trim() || "demo@example.com").toLowerCase(),
  passwordHash: demoPasswordHashFromEnv(process.env.PASSWORD_HASH),
  displayName: process.env.DISPLAY_NAME?.trim() || "Demo User",
};

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: false }));

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  console.warn("SESSION_SECRET is not set; using insecure default for local dev only.");
}

app.use(
  session({
    name: "sid",
    secret: sessionSecret ?? "dev-only-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
);

declare module "express-session" {
  interface SessionData {
    user?: { email: string; displayName: string };
  }
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (req.session.user) {
    next();
    return;
  }
  res.redirect("/login");
}

app.get("/", (_req, res) => {
  res.redirect("/login");
});

app.get("/login", (req, res) => {
  if (req.session.user) {
    res.redirect("/home");
    return;
  }
  res.render("login", { error: null });
});

app.post("/login", (req, res) => {
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const password = String(req.body.password ?? "");

  if (
    email === DEMO_USER.email.toLowerCase() &&
    bcrypt.compareSync(password, DEMO_USER.passwordHash)
  ) {
    req.session.user = { email: DEMO_USER.email, displayName: DEMO_USER.displayName };
    res.redirect("/home");
    return;
  }

  res.status(401).render("login", { error: "Invalid email or password." });
});

app.post("/logout", requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

app.get("/home", requireAuth, (req, res) => {
  res.render("home", { user: req.session.user! });
});

app.listen(PORT, () => {
  console.log(`Listening on http://127.0.0.1:${PORT}`);
});
