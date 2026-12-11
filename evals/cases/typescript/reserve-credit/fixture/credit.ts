export type Decision = "reserved" | "replayed" | "conflict" | "insufficient" | "invalid";
export class Credit {
  public constructor(_limit: number) {}
  public reserve(_id: string, _amount: number): Decision { return "reserved"; }
  public get available(): number { return 0; }
}
