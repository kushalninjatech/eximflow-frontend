import type { ConnectStart, Integrations, Provider } from "./logic";

/** Integrations (SET-13, ONB-05). Changes need `integrations:manage`. */
export interface IntegrationsApi {
  list(): Promise<Integrations>;
  /** Start connecting: send the person to `redirect_url`; `sync` activates the connection when they're back. */
  connect(provider: Provider): Promise<ConnectStart>;
  sync(provider: Provider): Promise<Integrations>;
  disconnect(provider: Provider): Promise<void>;
}
