const cloudinary = require("cloudinary").v2;

// Configure Cloudinary
// cloudinary.config({
//   cloud_name: "dbukb6wow", // Replace with your Cloud Name
//   api_key: "748224182993238", // Replace with your API Key
//   api_secret: "s27tBoMgAki8BPTgyWf7xcyWIBk", // Replace with your API Secret
// });
cloudinary.config({
  cloud_name: "dg7lp9vjs", // Replace with your Cloud Name
  api_key: "412685357117349", // Replace with your API Key
  api_secret: "F6aqm007xHvsFDyyDr2eZdwEXkQ", // Replace with your API Secret
});

module.exports = cloudinary;
