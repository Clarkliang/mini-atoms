# 视觉素材

首页背景由内置 ImageGen 生成，转换为 WebP 后保存在 `public/meadow.webp`。页面图标来自 lucide-react。Alex 的头像与 MORI 点单插图使用项目内的 SVG，在浏览器本地渲染。首页和 MORI 截图来自离线示例，`live.webp` 为工作台实际生成《纸间》第二版的截图，书堆插画是模型随 HTML 生成的内联 SVG。

## 平台操作与概要设计

`docs/platform/prompt.webp` 是工作台启用实时生成后，选择「咖啡点单」灵感、尚未发送的界面。`import.webp` 和 `projects.webp` 记录了导出 MORI 第二版、重新导入并在「我的项目」中查看副本的过程。截图使用独立浏览器会话，不含用户项目数据。

`docs/platform/architecture.svg` 是依据生成接口、工作台调度和发布接口绘制的架构图。`docs/gallery.webp` 是应用广场上线后的截图，卡片插画由 `src/lib/pages-gallery.ts` 中的 SVG 渲染。

## 《纸间》操作截图

`docs/zhijian/` 中的图片均来自浏览器截图。`prompt.webp`、`publish.webp` 和 `published.webp` 展示需求输入、公开发布确认和已有版本的发布回执。`v1.webp`、`v2.webp` 和 `changes.webp` 展示已保存的两版源码及差异。图中的耗时为本地回放时间。`desktop.webp` 与 `phone.webp` 来自解压同目录下的成品 ZIP 后启动的本地静态站点。

## 首页背景原始提示词

Create one edge-to-edge, horizontal 16:10 desktop wallpaper illustration, a luminous tranquil early-summer alpine landscape. This is ONLY the painted background art for a website, absolutely no typography or UI. Art direction: exquisite Japanese animation background painting in softly textured handpainted gouache, airy luminous color, nostalgic dreamy skies, elegant broad brushstrokes interspersed with crafted little details, a very fine painterly grain. A welcoming, fresh, unmistakably blue sky covers the upper 72 percent of the whole image. The sky grades naturally from a clear airy light cornflower sky blue at the top to a very pale milky blue and warm cream at the low horizon. A handful of gorgeous glowing ivory cumulus clouds, primarily at the far left and far right edges with some wispy streaks. The huge upper and middle center is quiet open light blue sky kept clear for an overlay, no objects. Lower quarter is a series of soft undulating sunlit spring-green grassy hills like rolling waves with painterly light and shadow; hills dip gently toward bottom center. Overlapping blue-teal hazy mountains in the distance. A tiny cluster of tall slim windswept green trees and a single little ivory cottage with a terracotta orange gable roof far to the RIGHT on the grassy ridge at 85 percent of width, 77 percent of height, a delicate cream trail curve. Tall grasses, a few tiny yellow and white wildflower dabs in foreground at bottom rim. A few very tiny distant white bird silhouettes on left in sky for scale. Bright, high-key, soft clean beautiful atmosphere. Glorious feeling of space. Simple legible composition with rich grassy greens and atmospheric depth solely in lower quarter, limited fine detail. No text, no graphics, no panels, no symbols, no logos, no people, no sun disc, no lens flare, no dark area at top, no frames.
