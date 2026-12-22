<p align="center">
  <img src="docs/images/banner.svg" alt="Frag: a playground for learning GLSL" width="100%" />
</p>

<p align="center">
  Type a function, see what it does.<br />
  <a href="https://frag.veiag.dev"><b>frag.veiag.dev</b></a> ·
  <a href="https://frag.veiag.dev/docs">Docs</a> ·
  <a href="#self-hosting">Self-hosting</a>
</p>

<p align="center">
  <img src="docs/images/editor-2d.jpg" alt="A shader on the left, its picture on the right" width="100%" />
</p>

Frag is for learning shaders. You write real GLSL ES 3.00 on the left and see the result on the right as you type: the curve of
one function, or the picture of a whole shader.

## Features

- **Functions as graphs.** A function of one `float` gets a curve and a strip with its brightness. A `vec3` one gets a strip of
  color. Values outside 0…1 are hatched, so you see what the screen would cut off.
- **Whole shaders.** `u_time`, `u_resolution` and `u_mouse` are filled in when declared. The graph icon next to a function
  (or Alt+G) opens it in a tab, and edits there go straight into the shader.
- **Sliders and time.** `uniform float n;` becomes a slider. Declare `u_time` to play, pause and scrub.
- **Colors.** A `vec3(…)` that looks like a color gets a swatch. Click it to pick another.
- **Helpful errors.** The compiler's own message at the right line, with a plain explanation of the common ones.
- **Live docs.** What `sin`, `fract`, `step`, `smoothstep`, `mix` and others are for, in graphs you can edit.
- **Your files stay yours.** They are saved in the browser, and a share link holds the whole code. Sign in only if you want some of
  them in the cloud, on every device.

<table>
  <tr>
    <td width="50%"><img src="docs/images/editor-1d.jpg" alt="The graph of one function with sliders" /></td>
    <td width="50%"><img src="docs/images/files.jpg" alt="Saved files with pictures" /></td>
  </tr>
  <tr>
    <td align="center"><sub>One function, with sliders</sub></td>
    <td align="center"><sub>All your files at a glance</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/images/docs.jpg" alt="The docs page of smoothstep" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub>Docs with live, editable graphs</sub></td>
  </tr>
</table>

## Development

```sh
npm install
npm run dev      # http://localhost:5299, with the server on :3001
npm test
npm run build    # the site, in dist/
npm run og       # link preview pictures, after adding a docs page (needs Chrome)
```

Docs pages are `src/docs/pages/*.mdx`, listed in `src/docs/toc.ts`.

## Self-hosting

`docker-compose.yml` is ready for Coolify: set the domain of the `frag` service and deploy. Elsewhere, build the `Dockerfile`, set the variables from [.env.example](.env.example) and mount a volume on `/app/data`. The server gives each page its title, description and preview picture, `robots.txt` and `sitemap.xml`.

**Sign up right after the first deploy**: without `ADMIN_EMAIL`, the first account is the admin.

## License

[MIT](LICENSE)
