# Frag

A playground for learning GLSL ES 3.00, in the spirit of [Vec](https://vec.veiag.dev). You write on the left and see the result on the right, as you type.

- **2D**: a whole fragment shader. `u_time`, `u_resolution` and `u_mouse` are filled in when declared.
- **1D**: notes about single functions. A function that takes one `float` gets a curve and a brightness strip; a `vec3` one gets a color strip. `uniform float n;` becomes a slider.
- In 2D, the graph icon next to such a function (or Alt+G) opens it in a tab with the same view. Edits go straight into the shader.
- A `vec3(…)` that looks like a color gets a swatch; click it to pick another.
- **Docs** (`/docs`): what a function can do, in live blocks you can edit. Pages are `src/docs/pages/*.mdx`, listed in `src/docs/toc.ts`.
- Everything is saved in this browser. Share puts the whole code into the link.
- **Cloud** (optional): sign in to open files on every device. Move a file there from its menu. An admin panel sets the limits.

```sh
npm install
npm run dev      # http://localhost:5299, with the server on :3001
npm test
npm run build    # the site, in dist/
npm run og       # link preview pictures, after adding a docs page (needs Chrome)
```

## Self-hosting

`docker-compose.yml` is ready for Coolify: set the domain of the `frag` service and deploy. Elsewhere, build the `Dockerfile`, set the variables from [.env.example](.env.example) and mount a volume on `/app/data`. The server gives each page its title, description and preview picture, `robots.txt` and `sitemap.xml`.

**Sign up right after the first deploy**: without `ADMIN_EMAIL`, the first account is the admin.

What it should do and why: [SPEC.md](SPEC.md) (in Ukrainian).
