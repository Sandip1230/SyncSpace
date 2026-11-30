require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

async function main() {
  const isProd = process.env.NODE_ENV === "production";
  const allowInProd = process.env.ALLOW_DEV_SEED === "true";

  if (isProd && !allowInProd) {
    console.error(
      "Refusing to seed dev accounts: NODE_ENV=production and ALLOW_DEV_SEED is not 'true'.\n" +
      "This script is for local/dev use only."
    );
    process.exit(1);
  }

  const {
    DEV_ADMIN_USERNAME,
    DEV_ADMIN_EMAIL,
    DEV_ADMIN_PASSWORD,
    DEV_FACULTY_USERNAME,
    DEV_FACULTY_EMAIL,
    DEV_FACULTY_PASSWORD,
    DEV_USER_EMAIL,
    DEV_USER_PASSWORD,
    MONGODB_URI,
  } = process.env;
  const users = [
    {
      username: (DEV_ADMIN_USERNAME || "Admin").trim(),
      email: (DEV_ADMIN_EMAIL || DEV_USER_EMAIL || "admin@example.com").trim().toLowerCase(),
      password: DEV_ADMIN_PASSWORD || DEV_USER_PASSWORD,
    },
    {
      username: (DEV_FACULTY_USERNAME || "Faculty").trim(),
      email: (DEV_FACULTY_EMAIL || "faculty@example.com").trim().toLowerCase(),
      password: DEV_FACULTY_PASSWORD || DEV_USER_PASSWORD,
    },
  ];

  if (users.some((user) => !user.username || !user.email || !user.password)) {
    console.error(
      "Set DEV_ADMIN_PASSWORD and DEV_FACULTY_PASSWORD (or DEV_USER_PASSWORD) in .env before running this."
    );
    process.exit(1);
  }
  if (
    users[0].username.toLowerCase() === users[1].username.toLowerCase() ||
    users[0].email === users[1].email
  ) {
    console.error("Admin and Faculty must have different usernames and email addresses.");
    process.exit(1);
  }
  if (!MONGODB_URI) {
    console.error("MONGODB_URI is not set — nothing to connect to.");
    process.exit(1);
  }

  await mongoose.connect(MONGODB_URI);

  for (const userConfig of users) {
    const hashedPassword = await bcrypt.hash(userConfig.password, 10);
    const user = await User.findOneAndUpdate(
      { email: userConfig.email },
      {
        username: userConfig.username,
        email: userConfig.email,
        password: hashedPassword,
        isVerified: true,
        otp: undefined,
        otpExpiresAt: undefined,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    console.log(`Dev account ready: ${user.username} <${user.email}> (isVerified: ${user.isVerified})`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});