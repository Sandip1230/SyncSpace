const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const { sendOtpEmail } = require("../Utils/mailer");

const router = express.Router();

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

function normalizeUsername(username) {
  return typeof username === "string" ? username.trim() : "";
}

function normalizeEmail(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function isEmailAuthenticationError(err) {
  return err.code === "EAUTH" || err.responseCode === 535;
}

function emailConfigurationError(res) {
  return res.status(503).json({
    error: "Email authentication failed. Check EMAIL_USER and EMAIL_PASS; Gmail requires an app password.",
  });
}

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

router.post("/login", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const identifier = normalizeUsername(username || email);
    if (!identifier || typeof password !== "string" || !password) {
      return res.status(400).json({ error: "Username/email and password required" });
    }

    const user = await User.findOne({
      $or: [{ username: identifier }, { email: identifier.toLowerCase() }],
    });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });
    if (!user.isVerified) return res.status(403).json({ error: "Please verify your email first" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
    res.json({ token, username: user.username });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ error: "Server error during login" });
  }
});

router.post("/signup", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const normalizedUsername = normalizeUsername(username);
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedUsername || !normalizedEmail || typeof password !== "string" || !password) {
      return res.status(400).json({ error: "All fields required" });
    }

    const existing = await User.findOne({
      $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
    });
    if (existing) {
      if (
        existing.isVerified ||
        existing.username !== normalizedUsername ||
        existing.email !== normalizedEmail
      ) {
        return res.status(409).json({ error: "Username or email already in use" });
      }

      const otp = generateOtp();
      existing.otp = otp;
      existing.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      await existing.save();
      await sendOtpEmail(normalizedEmail, otp);
      return res.json({ message: "OTP sent to email", email: existing.email });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const otp = generateOtp();
    const otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);

    const user = await User.create({
      username: normalizedUsername, email: normalizedEmail, password: hashedPassword,
      otp, otpExpiresAt, isVerified: false,
    });

    await sendOtpEmail(normalizedEmail, otp);

    res.status(201).json({ message: "OTP sent to email", email: user.email });
  } catch (err) {
    console.error("Signup error:", err.message);
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username or email already in use" });
    }
    if (isEmailAuthenticationError(err)) return emailConfigurationError(res);
    res.status(500).json({ error: "Server error during signup" });
  }
});

router.post("/verify-otp", async (req, res) => {
  try {
    const { email, otp } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.isVerified) return res.status(400).json({ error: "Already verified" });
    if (user.otp !== otp) return res.status(400).json({ error: "Invalid OTP" });
    if (user.otpExpiresAt < new Date()) return res.status(400).json({ error: "OTP expired" });

    user.isVerified = true;
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    await user.save();

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
    res.json({ token, username: user.username });
  } catch (err) {
    console.error("OTP verification error:", err.message);
    res.status(500).json({ error: "Server error during verification" });
  }
});

router.post("/resend-otp", async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.isVerified) return res.status(400).json({ error: "Already verified" });

    const otp = generateOtp();
    user.otp = otp;
    user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
    await user.save();

    await sendOtpEmail(normalizedEmail, otp);
    res.json({ message: "OTP resent" });
  } catch (err) {
    console.error("Resend OTP error:", err.message);
    if (isEmailAuthenticationError(err)) return emailConfigurationError(res);
    res.status(500).json({ error: "Server error resending OTP" });
  }
});

router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(404).json({ error: "No account with that email" });

    // A fresh OTP issued < (TTL - cooldown) ago means one was just sent —
    // block re-sends within the cooldown window without needing a new field.
    if (user.otpExpiresAt && user.otpExpiresAt.getTime() - Date.now() > OTP_TTL_MS - RESEND_COOLDOWN_MS) {
      return res.status(429).json({ error: "A code was just sent — please wait a minute before retrying." });
    }

    const otp = generateOtp();
    user.otp = otp;
    user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
    await user.save();

    await sendOtpEmail(normalizedEmail, otp);
    res.json({ message: "Reset code sent to email" });
  } catch (err) {
    console.error("Forgot password error:", err.message);
    if (isEmailAuthenticationError(err)) return emailConfigurationError(res);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/reset-password", async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.otp !== otp) return res.status(400).json({ error: "Invalid code" });
    if (user.otpExpiresAt < new Date()) return res.status(400).json({ error: "Code expired" });

    user.password = await bcrypt.hash(newPassword, 10);
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    await user.save();

    res.json({ message: "Password reset successful" });
  } catch (err) {
    console.error("Reset password error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;