// 一片櫻花瓣的輪廓（著色器用）：根部窄、上半圓、頂端一個缺口。她的雙翼與飛散的花瓣共用，離開翼面前後才是同一種花瓣。
// p：x 是離中線多遠（±0.42 是最寬處），y 從根部 0 到頂端 1。負的在裡面。
export const PETAL_EDGE = `float petalEdge(vec2 p){ float x = abs(p.x), y = p.y, d = y > .6 ? pow(x / .42, 2.1) + pow((y - .6) / .4, 2.2) - 1. : x / (.42 * pow(max(y, .001) / .6, .6)) - 1.; return max(d, (y - .885 - x * 1.25) * 3.); }`;
