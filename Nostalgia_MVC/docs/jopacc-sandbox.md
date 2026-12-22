# Local payment simulation

Set `JoPacc:DemoEnabled` to enable the JoPACC-labelled demo option in checkout.
The demo updates the local order and payment records and notifies the seller.
No bank, payment gateway, or external account is contacted. The reference
starts with `DEMO-`. Disable the option for deployments where simulated
payments should not be available.
