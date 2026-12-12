const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const authRoutes = require("./routes/authRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const deploymentRoutes = require("./routes/deploymentRoutes");
const incidentRoutes = require("./routes/incidentRoutes");
const postmortemRoutes = require("./routes/postmortemRoutes");
const correctiveActionRoutes = require("./routes/correctiveActionRoutes");
const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL,
  })
);
app.use(express.json({ limit: "10kb" }));
app.use("/api/auth", authRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/deployments", deploymentRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/postmortems", postmortemRoutes);
app.use("/api/corrective-actions", correctiveActionRoutes);
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Argus API is running",
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && error.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Malformed JSON request body",
    });
  }

  return res.status(500).json({
    success: false,
    message: "An unexpected server error occurred",
  });
});

module.exports = app;
