### resolve
| URL | size | before | one character class | after (this pull request) | faster | by the minima | rounds faster | result |
|---|---:|---:|---:|---:|---:|---:|---|---|
| base64 payload | 1 KB | 0.019 ms | 0.014 ms | 0.009 ms | 2.0x | 2.5x | 6 of 6 | equal |
| base64 payload | 100 KB | 0.312 ms | 0.089 ms | 0.018 ms | 17.6x | 15.9x | 6 of 6 | equal |
| base64 payload | 1 MB | 3.01 ms | 0.864 ms | 0.103 ms | 29.2x | 22.6x | 6 of 6 | equal |
| base64 payload | 16 MB | 47.0 ms | 13.7 ms | 2.56 ms | 18.4x | 17.2x | 6 of 6 | equal |
| base64 payload | 64 MB | 200.7 ms | 61.0 ms | 11.3 ms | 17.8x | 15.7x | 3 of 3 | equal |
| a line feed 64 KB into the payload | 1 KB | 0.018 ms | 0.015 ms | 0.009 ms | 1.9x | 2.6x | 6 of 6 | equal |
| a line feed 64 KB into the payload | 100 KB | 0.281 ms | 0.079 ms | 0.015 ms | 18.5x | 25.0x | 6 of 6 | equal |
| a line feed 64 KB into the payload | 1 MB | 0.252 ms | 0.060 ms | 0.015 ms | 17.1x | 20.1x | 6 of 6 | equal |
| a line feed 64 KB into the payload | 16 MB | 0.268 ms | 0.060 ms | 0.013 ms | 19.8x | 23.2x | 6 of 6 | equal |
| a line feed 64 KB into the payload | 64 MB | 0.332 ms | 0.103 ms | 0.015 ms | 22.1x | 23.4x | 3 of 3 | equal |

