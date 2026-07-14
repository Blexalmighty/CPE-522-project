/* ============================================================
   World Recipes IR System — app.js
   CPE 522
   ============================================================ */

/* ---- DOM references ---- */
const recipeList        = document.getElementById("recipeList");
const recipeLoading     = document.getElementById("recipeLoading");
const searchInput       = document.getElementById("searchInput");
const recipeTitle       = document.getElementById("recipeTitle");
const recipeMeta        = document.getElementById("recipeMeta");
const recipeDescription = document.getElementById("recipeDescription");
const ingredientsList   = document.getElementById("ingredientsList");
const instructionsList  = document.getElementById("instructionsList");
const deleteButton      = document.getElementById("deleteButton");

const form        = document.getElementById("recipeForm");
const formMessage = document.getElementById("formMessage");
const submitBtn   = document.getElementById("submitBtn");

const evalSearchInput   = document.getElementById("evalSearchInput");
const evalSearchBtn     = document.getElementById("evalSearchBtn");
const totalRelevantInput= document.getElementById("totalRelevantInput");
const evalResults       = document.getElementById("evalResults");
const evalLoading       = document.getElementById("evalLoading");
const evalSummary       = document.getElementById("evalSummary");
const evalSummaryText   = document.getElementById("evalSummaryText");
const evalBarChart      = document.getElementById("evalBarChart");

const precisionValue = document.getElementById("precisionValue");
const recallValue    = document.getElementById("recallValue");
const f1Value        = document.getElementById("f1Value");
const retrievedValue = document.getElementById("retrievedValue");
const precisionSub   = document.getElementById("precisionSub");
const recallSub      = document.getElementById("recallSub");
const f1Sub          = document.getElementById("f1Sub");

/* ---- State ---- */
let recipes          = [];
let selectedRecipeId = null;

// IR Evaluation state
// relevanceMap: { recipe_id: true | false | null }
let relevanceMap     = {};
let currentResults   = [];

/* ============================================================
   TAB NAVIGATION
   ============================================================ */
const tabBtns   = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;

    tabBtns.forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    tabPanels.forEach((p) => {
      if (p.id === `panel-${target}`) {
        p.removeAttribute("hidden");
        p.classList.add("active");
      } else {
        p.setAttribute("hidden", "");
        p.classList.remove("active");
      }
    });

    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
  });
});

/* ============================================================
   BROWSE TAB — load & render recipes
   ============================================================ */
async function loadRecipes() {
  recipeLoading.style.display = "flex";
  recipeList.style.display    = "none";

  try {
    const res  = await fetch("/recipes");
    const data = await res.json();
    recipes = data;

    recipeLoading.style.display = "none";
    recipeList.style.display    = "grid";

    renderRecipes();

    if (data.length > 0) {
      selectRecipe(data[0].recipe_id);
    } else {
      clearDetails();
    }
  } catch (err) {
    recipeLoading.innerHTML =
      '<span style="color:var(--danger)">⚠ Unable to load recipes. Is the server running?</span>';
    console.error(err);
  }
}

function renderRecipes() {
  const term     = searchInput.value.trim().toLowerCase();
  const filtered = recipes.filter((r) => {
    const hay = `${r.name} ${r.country} ${r.region} ${r.category} ${r.description || ""}`.toLowerCase();
    return hay.includes(term);
  });

  if (!filtered.length) {
    recipeList.innerHTML =
      '<p style="color:var(--muted);font-size:0.88rem;padding:0.5rem">No recipes matched your search.</p>';
    return;
  }

  recipeList.innerHTML = filtered
    .map((r) => {
      const activeClass = r.recipe_id === selectedRecipeId ? "active" : "";
      return `
        <div class="recipe-card ${activeClass}" data-id="${r.recipe_id}" tabindex="0" role="button" aria-label="${r.name}">
          <h3>${r.name}</h3>
          <p>${r.country} &bull; ${r.region}</p>
          <p>${r.category}</p>
          <span class="recipe-tag">${r.difficulty}</span>
        </div>`;
    })
    .join("");
}

recipeList.addEventListener("click", (e) => {
  const card = e.target.closest(".recipe-card");
  if (!card) return;
  selectRecipe(Number(card.dataset.id));
});

recipeList.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    const card = e.target.closest(".recipe-card");
    if (card) selectRecipe(Number(card.dataset.id));
  }
});

searchInput.addEventListener("input", renderRecipes);

/* ---- Select a recipe and load its details ---- */
async function selectRecipe(recipeId) {
  selectedRecipeId = recipeId;
  renderRecipes();

  try {
    const [recipeRes, ingrRes, instrRes] = await Promise.all([
      fetch(`/recipes/${recipeId}`),
      fetch(`/recipes/${recipeId}/ingredients`),
      fetch(`/recipes/${recipeId}/instructions`),
    ]);

    if (!recipeRes.ok) throw new Error("Recipe not found");

    const recipe       = await recipeRes.json();
    const ingredients  = await ingrRes.json();
    const instructions = await instrRes.json();

    recipeTitle.textContent = recipe.name;
    recipeMeta.textContent  =
      `${recipe.country} · ${recipe.region} · ${recipe.category} · ` +
      `${recipe.difficulty} · Prep ${recipe.prep_time_min}m · Cook ${recipe.cook_time_min}m · Serves ${recipe.servings}`;
    recipeDescription.textContent = recipe.description || "No description available.";

    ingredientsList.innerHTML = ingredients.length
      ? ingredients
          .map((i) => `<li>${i.ingredient_name}${i.quantity ? ` — ${i.quantity}` : ""}${i.unit ? ` ${i.unit}` : ""}</li>`)
          .join("")
      : "<li>No ingredients listed.</li>";

    instructionsList.innerHTML = instructions.length
      ? instructions.map((s) => `<li>${s.instruction}</li>`).join("")
      : "<li>No instructions listed.</li>";

  } catch (err) {
    console.error(err);
    clearDetails();
  }
}

/* ---- Delete ---- */
deleteButton.addEventListener("click", async () => {
  if (!selectedRecipeId) return;
  if (!confirm("Delete this recipe? This cannot be undone.")) return;

  try {
    const res = await fetch(`/recipes/${selectedRecipeId}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Delete failed");
    recipes = recipes.filter((r) => r.recipe_id !== selectedRecipeId);
    selectedRecipeId = null;
    renderRecipes();
    clearDetails();
  } catch (err) {
    alert("Could not delete recipe.");
    console.error(err);
  }
});

function clearDetails() {
  recipeTitle.textContent       = "Choose a recipe →";
  recipeMeta.textContent        = "";
  recipeDescription.textContent = "Select any recipe from the list to see full details.";
  ingredientsList.innerHTML     = "<li>No ingredients listed.</li>";
  instructionsList.innerHTML    = "<li>No instructions listed.</li>";
}

/* ============================================================
   ADD TAB — submit form
   ============================================================ */
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formMessage.textContent  = "";
  formMessage.className    = "form-message";
  submitBtn.textContent    = "Saving…";
  submitBtn.disabled       = true;

  const fd = new FormData(form);
  const payload = {
    name:          fd.get("name"),
    country:       fd.get("country"),
    region:        fd.get("region"),
    category:      fd.get("category"),
    prep_time_min: Number(fd.get("prep_time_min")),
    cook_time_min: Number(fd.get("cook_time_min")),
    servings:      Number(fd.get("servings")),
    difficulty:    fd.get("difficulty"),
    description:   fd.get("description"),
  };

  try {
    const res = await fetch("/recipes", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(payload),
    });

    if (!res.ok) throw new Error("Create failed");

    const created = await res.json();
    recipes = [created, ...recipes];
    form.reset();
    formMessage.textContent = "✅ Recipe added successfully!";
    formMessage.classList.add("success");

    // Switch to Browse and highlight new recipe
    document.querySelector('[data-tab="browse"]').click();
    setTimeout(() => selectRecipe(created.recipe_id), 100);

  } catch (err) {
    formMessage.textContent = "❌ Unable to add recipe. Please check all fields.";
    formMessage.classList.add("error");
    console.error(err);
  } finally {
    submitBtn.textContent = "💾 Save Recipe";
    submitBtn.disabled    = false;
  }
});

/* ============================================================
   EVALUATE TAB — IR search and metrics
   ============================================================ */

evalSearchBtn.addEventListener("click", runIRSearch);
evalSearchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") runIRSearch(); });
totalRelevantInput.addEventListener("input", updateMetrics);

async function runIRSearch() {
  const q = evalSearchInput.value.trim();
  if (!q) return;

  // Reset relevance map for new query
  relevanceMap   = {};
  currentResults = [];
  evalResults.innerHTML = "";
  evalSummary.style.display = "none";
  retrievedValue.textContent = "0";
  precisionValue.textContent = "—";
  recallValue.textContent    = "—";
  f1Value.textContent        = "—";
  precisionSub.textContent   = "Mark results to compute";
  recallSub.textContent      = "Mark results to compute";
  f1Sub.textContent          = "Mark results to compute";

  evalLoading.style.display = "flex";

  try {
    const res  = await fetch(`/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();

    evalLoading.style.display = "none";
    currentResults = data.results;
    retrievedValue.textContent = data.total;

    if (!data.results.length) {
      evalResults.innerHTML =
        '<p style="color:var(--muted);padding:1rem">No results found for that query.</p>';
      return;
    }

    renderEvalResults(data.results);

  } catch (err) {
    evalLoading.style.display = "none";
    evalResults.innerHTML =
      '<p style="color:var(--danger);padding:1rem">⚠ Search failed. Is the server running?</p>';
    console.error(err);
  }
}

function renderEvalResults(results) {
  evalResults.innerHTML = results
    .map((r) => {
      const rel = relevanceMap[r.recipe_id];
      return `
        <div class="eval-result-card ${rel === true ? "relevant-yes" : rel === false ? "relevant-no" : ""}"
             id="eval-card-${r.recipe_id}" data-id="${r.recipe_id}">
          <div class="eval-result-info">
            <h3>${r.name}</h3>
            <p>${r.country} · ${r.region} · ${r.category} · ${r.difficulty}</p>
            <p style="margin-top:0.3rem;font-size:0.78rem">${r.description ? r.description.slice(0, 110) + (r.description.length > 110 ? "…" : "") : ""}</p>
            <span class="score-badge">Relevance score: ${r.relevance_score}</span>
          </div>
          <div class="eval-relevance-btns">
            <button class="rel-btn yes ${rel === true  ? "active" : ""}" onclick="markRelevance(${r.recipe_id}, true)">✅ Relevant</button>
            <button class="rel-btn no  ${rel === false ? "active" : ""}" onclick="markRelevance(${r.recipe_id}, false)">❌ Not Relevant</button>
          </div>
        </div>`;
    })
    .join("");
}

function markRelevance(recipeId, isRelevant) {
  relevanceMap[recipeId] = isRelevant;

  // Update card class
  const card = document.getElementById(`eval-card-${recipeId}`);
  if (card) {
    card.classList.toggle("relevant-yes", isRelevant === true);
    card.classList.toggle("relevant-no",  isRelevant === false);

    // Update button active states
    const [yesBtn, noBtn] = card.querySelectorAll(".rel-btn");
    yesBtn.classList.toggle("active", isRelevant === true);
    noBtn.classList.toggle("active",  isRelevant === false);
  }

  updateMetrics();
}

// Expose globally so inline onclick handlers work
window.markRelevance = markRelevance;

function updateMetrics() {
  const totalRetrieved  = currentResults.length;
  const totalRelevantDB = Math.max(1, parseInt(totalRelevantInput.value, 10) || 1);

  if (totalRetrieved === 0) return;

  const judged         = Object.values(relevanceMap).filter((v) => v !== null);
  const relevantHits   = Object.values(relevanceMap).filter((v) => v === true).length;

  if (judged.length === 0) {
    precisionValue.textContent = "—";
    recallValue.textContent    = "—";
    f1Value.textContent        = "—";
    precisionSub.textContent   = "Mark results to compute";
    recallSub.textContent      = "Mark results to compute";
    f1Sub.textContent          = "Mark results to compute";
    evalSummary.style.display  = "none";
    return;
  }

  const precision = relevantHits / totalRetrieved;
  const recall    = relevantHits / totalRelevantDB;
  const f1        = (precision + recall > 0)
    ? (2 * precision * recall) / (precision + recall)
    : 0;

  const pPct = Math.round(precision * 100);
  const rPct = Math.round(recall    * 100);
  const fPct = Math.round(f1        * 100);

  precisionValue.textContent = `${pPct}%`;
  recallValue.textContent    = `${rPct}%`;
  f1Value.textContent        = `${fPct}%`;

  precisionSub.textContent = `${relevantHits} relevant of ${totalRetrieved} retrieved`;
  recallSub.textContent    = `${relevantHits} of ${totalRelevantDB} relevant in DB`;
  f1Sub.textContent        = `Harmonic mean of P & R`;

  // Colour metric cards by quality (Notion-style flat tones)
  const metricPrecision = document.getElementById("metricPrecision");
  const metricRecall    = document.getElementById("metricRecall");
  const metricF1        = document.getElementById("metricF1");

  const colourCard = (card, val) => {
    card.style.borderColor =
      val >= 0.7 ? "#0f7b6c" :   /* Notion green */
      val >= 0.4 ? "#c99f35" :   /* Notion amber */
                   "#e03e3e";    /* Notion red   */
  };

  colourCard(metricPrecision, precision);
  colourCard(metricRecall,    recall);
  colourCard(metricF1,        f1);

  // Evaluation summary
  evalSummary.style.display = "block";
  const quality =
    f1 >= 0.7 ? "good — the system retrieves relevant documents effectively." :
    f1 >= 0.4 ? "moderate — there is room to improve search coverage or precision." :
                "low — the query may be too broad/narrow, or results need review.";

  const q = evalSearchInput.value.trim();
  evalSummaryText.textContent =
    `For the query "${q}": the system retrieved ${totalRetrieved} record(s). ` +
    `You judged ${relevantHits} as relevant. ` +
    `Precision = ${pPct}%, Recall = ${rPct}%, F1 = ${fPct}%. ` +
    `Overall retrieval quality is ${quality}`;

  evalBarChart.innerHTML = `
    <div class="bar-row">
      <span class="bar-label">Precision</span>
      <div class="bar-track"><div class="bar-fill precision" style="width:${pPct}%"></div></div>
      <span class="bar-pct">${pPct}%</span>
    </div>
    <div class="bar-row">
      <span class="bar-label">Recall</span>
      <div class="bar-track"><div class="bar-fill recall" style="width:${rPct}%"></div></div>
      <span class="bar-pct">${rPct}%</span>
    </div>
    <div class="bar-row">
      <span class="bar-label">F1-Score</span>
      <div class="bar-track"><div class="bar-fill f1" style="width:${fPct}%"></div></div>
      <span class="bar-pct">${fPct}%</span>
    </div>`;
}

/* ============================================================
   INIT
   ============================================================ */
loadRecipes();
