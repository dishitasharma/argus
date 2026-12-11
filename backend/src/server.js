require("dotenv").config();

const app = require("./app");
const connectDatabase = require("./config/database");
const PORT = process.env.PORT || 5000;
const startServer = async () => {
  await connectDatabase();

  app.listen(PORT, () => {
    console.log(`Argus API running on port ${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });
};
startServer();