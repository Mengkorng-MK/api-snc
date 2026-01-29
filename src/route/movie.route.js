const movies_controller = require("../controller/movies.controller");
const uploadCategory = require("../util/middleware/uploadCategory");
const categories = (app) => {
    app.get("/api/moives", movies_controller.getall);
    app.post("/api/moives", uploadCategory, movies_controller.create);
    app.put("/api/moives/:id", uploadCategory, movies_controller.update);
    app.delete("/api/moives/:id", movies_controller.remove);
};
module.exports = categories;
