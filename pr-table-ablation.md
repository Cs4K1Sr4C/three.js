### ablation
| attributes | page | vertices | final | final without the typed min / max | slower without it | the 4 passes |
|---|---|---:|---:|---:|---:|---|
| plain | clean | 16384 | 3.05 ms | 3.10 ms | 1.02x | 0.89 1.00 1.06 1.20 |
| plain | clean | 131072 | 16.6 ms | 19.2 ms | 1.16x | 1.27 1.30 0.93 1.28 |
| plain | clean | 1048576 | 104.1 ms | 147.2 ms | 1.41x | 1.40 1.34 1.47 1.45 |
| plain | polluted | 16384 | 2.35 ms | 4.35 ms | 1.85x | 1.65 2.00 2.76 1.56 |
| plain | polluted | 131072 | 23.6 ms | 32.8 ms | 1.39x | 1.43 1.38 1.79 1.36 |
| plain | polluted | 1048576 | 164.6 ms | 244.8 ms | 1.49x | 1.46 1.65 1.44 1.46 |
| quantized | clean | 16384 | 4.40 ms | 7.90 ms | 1.80x | 1.39 1.82 2.24 1.82 |
| quantized | clean | 131072 | 38.0 ms | 62.3 ms | 1.64x | 1.68 1.77 1.54 1.65 |
| quantized | clean | 1048576 | 293.0 ms | 470.4 ms | 1.61x | 1.66 1.61 1.60 1.59 |
| quantized | polluted | 16384 | 4.90 ms | 8.45 ms | 1.72x | 2.11 1.93 2.89 1.41 |
| quantized | polluted | 131072 | 38.0 ms | 70.3 ms | 1.85x | 1.81 2.00 1.82 1.97 |
| quantized | polluted | 1048576 | 300.9 ms | 551.8 ms | 1.83x | 1.90 1.79 1.87 1.81 |

