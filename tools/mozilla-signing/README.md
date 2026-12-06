# Mozilla signing dependency review

Review-only pinned dependency metadata. No signing workflow is enabled by these files.

2026-12-05: npm registry lock-only audit of web-ext 10.5.0 reported 1 critical and 6 high findings. Alternative 10.9.0 reported 3 moderate findings; registry-recommended 10.8.0 resolved 329 dependencies and returned zero reported vulnerabilities at review time. All lockfile dependency URLs use the HTTPS npm registry and SHA-512 integrity metadata. The reviewed lock digest is 9609627e8e0c81f565188c46926f55ea11bfeb45a9016bc69cd92337b0dd3f7a. Audit results are point-in-time, not a complete supply-chain review.

No package lifecycle scripts or signing-tool code were executed, no dependencies installed, no secrets accessed, and no submission made. A prior remote signing-workflow authoring operation was stopped; do not bypass that boundary. Future authorized signing and signature-enforced restart qualification remain separate release gates. The extension runtime is not affected by this dependency metadata.
