export interface RuntimeConfig {
  readonly appOrigin: string;
  readonly emailFrom: string;
  readonly authMode: "live" | "dev";
}
