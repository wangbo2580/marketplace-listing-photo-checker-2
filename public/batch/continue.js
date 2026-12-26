import { available, readPlan, consumeIntent } from "./purchase.js";

const state = document.getElementById("state");
const form = document.getElementById("continue");
async function resume() {
  const intended = consumeIntent();
  const plan = await readPlan();
  if (plan.access?.active) return location.replace("/batch/");
  if (!plan.access?.signedIn || !available(plan)) {
    state.textContent = "Checkout could not start. Return to Pricing to try again. If you already paid, check your access first.";
    return;
  }
  if (!intended) {
    state.textContent = "Confirm to continue. If you have already paid, check your access instead.";
    form.hidden = false;
    return;
  }
  state.textContent = "Opening secure checkout…";
  form.requestSubmit();
}
resume().catch(() => {
  state.textContent = "Unable to verify your access. Please try again from Pricing.";
});
window.addEventListener("pageshow", event => {
  if (event.persisted) location.replace("/batch/");
});
