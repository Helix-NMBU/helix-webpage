// Shared by the member app and API.
export interface WorkspaceSeason {
  code: string;
  startsOn: string;
  endsOn: string;
  state: "upcoming" | "current" | "earlier";
}
