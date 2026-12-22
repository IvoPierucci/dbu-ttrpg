// Two blank characters trade a Basic Attack: what every fight looks like, and a check that the simulator runs.
export const characters = ["Red", "Blue"];

export default async (sim, red, blue) => {
  await sim.use(red, "power-up");
  await sim.attack(red, blue, "Basic Attack", { hits: true });
  await sim.turnOf(blue);
  await sim.life(blue, 0.3);
  await sim.offers();
  await sim.attack(blue, red, "Basic Attack");
  sim.why(blue);
};
