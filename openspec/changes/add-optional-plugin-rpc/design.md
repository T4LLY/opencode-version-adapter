## Design
Expose a narrow optional controller, not a native context. Consumer owns portable RPC definitions and handlers. V2 maps register/emit/dispose; V1 omits the controller. Register during binding setup only; rollback on binding or adapter failure and dispose after normal consumer cleanup. No persistent state or TUI API in OVA.
