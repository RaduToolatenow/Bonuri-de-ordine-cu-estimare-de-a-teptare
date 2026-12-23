/** D-027: "turn is near" is due once `limit` or fewer tickets are ahead in the call order. */
export function nearTurnDue(ahead: number, limit: number): boolean {
  return ahead <= limit;
}
