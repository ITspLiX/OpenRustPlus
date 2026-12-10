export function advanceVoyage(position, simulation, elapsed) {
  if (![position.x, position.y, simulation?.speed, simulation?.heading, elapsed].every(Number.isFinite)) return { ...position };
  const seconds = Math.max(0, Math.min(.25, elapsed)), angle = simulation.heading * Math.PI / 180;
  return { x: position.x + Math.max(0, simulation.speed) * Math.cos(angle) * seconds,
    y: position.y + Math.max(0, simulation.speed) * Math.sin(angle) * seconds };
}
