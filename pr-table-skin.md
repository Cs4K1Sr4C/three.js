### skin
| weights | page | vertices | before | after | faster | fastest calls | rounds faster | same code twice | result |
|---|---|---:|---:|---:|---:|---:|---|---:|---|
| Float32, 4 components | clean | 16384 | 0.142 ms | 0.122 ms | 1.16x | 1.14x | 8 of 8 | 0.99x | equal |
| Float32, 4 components | clean | 131072 | 1.03 ms | 0.855 ms | 1.21x | 1.27x | 8 of 8 | 0.99x | equal |
| Float32, 4 components | clean | 1048576 | 12.3 ms | 6.62 ms | 1.85x | 1.25x | 8 of 8 | 0.99x | equal |
| Float32, 4 components | polluted | 16384 | 2.85 ms | 0.122 ms | 23.40x | 24.37x | 8 of 8 | 1.00x | equal |
| Float32, 4 components | polluted | 131072 | 23.2 ms | 0.850 ms | 27.30x | 27.83x | 8 of 8 | 1.01x | equal |
| Float32, 4 components | polluted | 1048576 | 186.6 ms | 6.62 ms | 28.18x | 27.74x | 8 of 8 | 1.01x | equal |
| Float32, sums of zero, NaN and negative weights | clean | 16384 | 0.152 ms | 0.116 ms | 1.32x | 1.31x | 8 of 8 | 1.02x | equal |
| Float32, sums of zero, NaN and negative weights | clean | 131072 | 1.11 ms | 0.771 ms | 1.44x | 1.52x | 8 of 8 | 1.02x | equal |
| Float32, sums of zero, NaN and negative weights | clean | 1048576 | 12.9 ms | 5.94 ms | 2.18x | 1.44x | 8 of 8 | 0.99x | equal |
| Float32, sums of zero, NaN and negative weights | polluted | 16384 | 2.83 ms | 0.113 ms | 25.19x | 24.94x | 8 of 8 | 1.00x | equal |
| Float32, sums of zero, NaN and negative weights | polluted | 131072 | 23.2 ms | 0.764 ms | 30.34x | 31.41x | 8 of 8 | 0.99x | equal |
| Float32, sums of zero, NaN and negative weights | polluted | 1048576 | 185.3 ms | 5.96 ms | 31.10x | 31.25x | 8 of 8 | 1.01x | equal |
| Uint8 normalized (old loop) | clean | 16384 | 2.26 ms | 2.27 ms | 0.99x | 1.09x | 4 of 8 | 1.08x | equal |
| Uint8 normalized (old loop) | clean | 131072 | 9.30 ms | 9.19 ms | 1.01x | 1.01x | 4 of 8 | 1.00x | equal |
| Uint8 normalized (old loop) | clean | 1048576 | 48.7 ms | 49.2 ms | 0.99x | 0.99x | 2 of 8 | 1.01x | equal |
| Uint8 normalized (old loop) | polluted | 16384 | 3.35 ms | 3.36 ms | 1.00x | 1.00x | 1 of 8 | 1.00x | equal |
| Uint8 normalized (old loop) | polluted | 131072 | 26.9 ms | 26.6 ms | 1.01x | 1.00x | 6 of 8 | 1.01x | equal |
| Uint8 normalized (old loop) | polluted | 1048576 | 214.7 ms | 213.2 ms | 1.01x | 1.01x | 5 of 8 | 1.00x | equal |

