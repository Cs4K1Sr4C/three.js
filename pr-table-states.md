### states
| attributes | page | vertices | before | typed min / max | bytes copied | one buffer (final) | final / before | bytes |
|---|---|---:|---:|---:|---:|---:|---:|---|
| plain | clean | 16384 | 10.9 ms | 12.8 ms | 8.00 ms | 3.20 ms | 3.41x | equal |
| plain | clean | 131072 | 64.4 ms | 59.5 ms | 44.4 ms | 15.4 ms | 4.18x | equal |
| plain | clean | 1048576 | 411.7 ms | 377.9 ms | 277.1 ms | 105.8 ms | 3.89x | equal |
| plain | polluted | 16384 | 14.3 ms | 13.9 ms | 8.80 ms | 3.10 ms | 4.61x | equal |
| plain | polluted | 131072 | 88.3 ms | 86.0 ms | 48.7 ms | 31.9 ms | 2.77x | equal |
| plain | polluted | 1048576 | 557.8 ms | 522.1 ms | 325.9 ms | 176.3 ms | 3.16x | equal |
| quantized | clean | 16384 | 23.9 ms | 25.0 ms | 11.5 ms | 5.70 ms | 4.19x | equal |
| quantized | clean | 131072 | 160.0 ms | 136.5 ms | 91.5 ms | 40.1 ms | 3.99x | equal |
| quantized | clean | 1048576 | 1106.0 ms | 950.5 ms | 544.2 ms | 315.7 ms | 3.50x | equal |
| quantized | polluted | 16384 | 25.4 ms | 26.4 ms | 13.6 ms | 3.90 ms | 6.51x | equal |
| quantized | polluted | 131072 | 165.0 ms | 141.8 ms | 79.5 ms | 39.3 ms | 4.20x | equal |
| quantized | polluted | 1048576 | 1249.5 ms | 971.6 ms | 512.2 ms | 298.7 ms | 4.18x | equal |

