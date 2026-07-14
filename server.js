const { Client } = require("pg");
const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Fly.io injects DATABASE_URL automatically when a Postgres DB is attached.
// Locally it falls back to the hardcoded values below.
const con = process.env.DATABASE_URL
    ? new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },   // required on Fly.io
    })
    : new Client({
        user: "postgres",
        host: "localhost",
        database: "world_recipes_db",
        password: "819111",
        port: 5432,
    });

con.connect()
    .then(async () => {
        console.log("Connected to PostgreSQL");

        try {
            const sql = fs.readFileSync(
                path.join(__dirname, "world_recipes.sql"),
                "utf8"
            );

            await con.query(sql);

            console.log("Database initialized successfully.");
        } catch (err) {
            console.error("Error executing SQL file:", err);
        }
    })
    .catch((err) => {
        console.error("Database connection error:", err);
    });


/* ==========================================
   GET ALL RECIPES
========================================== */

app.get("/recipes", async (req, res) => {
    try {
        const result = await con.query(
            "SELECT * FROM recipes ORDER BY recipe_id"
        );

        res.json(result.rows);

    } catch (err) {
        console.error(err);
        res.status(500).json({
            error: "Failed to fetch recipes."
        });
    }
});

/* ==========================================
   SERVER-SIDE IR SEARCH
   GET /search?q=<term>
   Searches name, country, region, category, description
   Returns matched rows with a relevance rank.
========================================== */

app.get("/search", async (req, res) => {
    const q = (req.query.q || "").trim();

    if (!q) {
        return res.json({ results: [], total: 0, query: q });
    }

    try {
        // Use PostgreSQL full-text style ILIKE search across key fields.
        // We also compute a simple relevance score: how many fields match.
        const result = await con.query(
            `SELECT *,
                (
                    (CASE WHEN name        ILIKE $1 THEN 3 ELSE 0 END) +
                    (CASE WHEN country     ILIKE $1 THEN 2 ELSE 0 END) +
                    (CASE WHEN region      ILIKE $1 THEN 2 ELSE 0 END) +
                    (CASE WHEN category    ILIKE $1 THEN 2 ELSE 0 END) +
                    (CASE WHEN description ILIKE $1 THEN 1 ELSE 0 END)
                ) AS relevance_score
             FROM recipes
             WHERE
                name        ILIKE $1 OR
                country     ILIKE $1 OR
                region      ILIKE $1 OR
                category    ILIKE $1 OR
                description ILIKE $1
             ORDER BY relevance_score DESC, recipe_id ASC`,
            [`%${q}%`]
        );

        res.json({
            results: result.rows,
            total: result.rowCount,
            query: q
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Search failed." });
    }
});

/* ==========================================
   RECIPE STATS  (for IR Evaluation panel)
   GET /recipes/stats
   Returns total recipe count and category/region breakdown.
========================================== */

app.get("/recipes/stats", async (req, res) => {
    try {
        const [countRes, categoryRes, regionRes, difficultyRes] = await Promise.all([
            con.query("SELECT COUNT(*) AS total FROM recipes"),
            con.query("SELECT category, COUNT(*) AS count FROM recipes GROUP BY category ORDER BY count DESC"),
            con.query("SELECT region,  COUNT(*) AS count FROM recipes GROUP BY region  ORDER BY count DESC"),
            con.query("SELECT difficulty, COUNT(*) AS count FROM recipes GROUP BY difficulty ORDER BY count DESC")
        ]);

        res.json({
            total: parseInt(countRes.rows[0].total, 10),
            byCategory:   categoryRes.rows,
            byRegion:     regionRes.rows,
            byDifficulty: difficultyRes.rows
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch stats." });
    }
});

/* ==========================================
   GET ONE RECIPE
========================================== */

app.get("/recipes/:id", async (req, res) => {

    try {

        const result = await con.query(
            "SELECT * FROM recipes WHERE recipe_id = $1",
            [req.params.id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Recipe not found"
            });
        }

        res.json(result.rows[0]);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: "Database error"
        });

    }

});

/* ==========================================
   ADD NEW RECIPE
========================================== */

app.post("/recipes", async (req, res) => {

    const {
        name,
        country,
        region,
        category,
        prep_time_min,
        cook_time_min,
        servings,
        difficulty,
        description
    } = req.body;

    try {

        const result = await con.query(

            `INSERT INTO recipes
            (
                name,
                country,
                region,
                category,
                prep_time_min,
                cook_time_min,
                servings,
                difficulty,
                description
            )

            VALUES
            ($1,$2,$3,$4,$5,$6,$7,$8,$9)

            RETURNING *;`,

            [
                name,
                country,
                region,
                category,
                prep_time_min,
                cook_time_min,
                servings,
                difficulty,
                description
            ]

        );

        res.status(201).json(result.rows[0]);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: "Failed to add recipe."
        });

    }

});

/* ==========================================
   UPDATE RECIPE
========================================== */

app.put("/recipes/:id", async (req, res) => {

    const {
        name,
        country,
        region,
        category,
        prep_time_min,
        cook_time_min,
        servings,
        difficulty,
        description
    } = req.body;

    try {

        const result = await con.query(

            `UPDATE recipes

            SET

            name=$1,
            country=$2,
            region=$3,
            category=$4,
            prep_time_min=$5,
            cook_time_min=$6,
            servings=$7,
            difficulty=$8,
            description=$9

            WHERE recipe_id=$10

            RETURNING *;`,

            [

                name,
                country,
                region,
                category,
                prep_time_min,
                cook_time_min,
                servings,
                difficulty,
                description,
                req.params.id

            ]

        );

        if (result.rowCount === 0) {

            return res.status(404).json({
                error: "Recipe not found"
            });

        }

        res.json(result.rows[0]);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: "Failed to update recipe."
        });

    }

});

/* ==========================================
   DELETE RECIPE
========================================== */

app.delete("/recipes/:id", async (req, res) => {

    try {

        const result = await con.query(

            "DELETE FROM recipes WHERE recipe_id=$1 RETURNING *",

            [req.params.id]

        );

        if (result.rowCount === 0) {

            return res.status(404).json({
                error: "Recipe not found"
            });

        }

        res.json({
            message: "Recipe deleted successfully",
            recipe: result.rows[0]
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: "Failed to delete recipe."
        });

    }

});

/* ==========================================
   GET INGREDIENTS OF A RECIPE
========================================== */

app.get("/recipes/:id/ingredients", async (req, res) => {

    try {

        const result = await con.query(

            "SELECT * FROM ingredients WHERE recipe_id=$1 ORDER BY ingredient_id",

            [req.params.id]

        );

        res.json(result.rows);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: "Failed to fetch ingredients."
        });

    }

});

/* ==========================================
   GET INSTRUCTIONS OF A RECIPE
========================================== */

app.get("/recipes/:id/instructions", async (req, res) => {

    try {

        const result = await con.query(

            "SELECT * FROM instructions WHERE recipe_id=$1 ORDER BY step_number",

            [req.params.id]

        );

        res.json(result.rows);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: "Failed to fetch instructions."
        });

    }

});
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});