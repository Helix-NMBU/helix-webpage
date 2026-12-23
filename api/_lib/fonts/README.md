# CV fonts

Noto Sans Regular and Bold are redistributed unmodified under the SIL Open Font License 1.1. See [OFL.txt](OFL.txt) for the complete license and copyright notice.

Source: the official [Noto font repository](https://github.com/notofonts/noto-fonts/tree/main/hinted/ttf/NotoSans). Files downloaded on 2026-10-06:

- https://raw.githubusercontent.com/notofonts/noto-fonts/main/hinted/ttf/NotoSans/NotoSans-Regular.ttf
- https://raw.githubusercontent.com/notofonts/noto-fonts/main/hinted/ttf/NotoSans/NotoSans-Bold.ttf
- https://raw.githubusercontent.com/notofonts/noto-fonts/main/LICENSE

The renderer embeds subsets of these fonts into each generated PDF. Norwegian characters, Latin diacritics, Greek and Cyrillic are supported. Characters outside the font's coverage return an explicit error instead of disappearing or rendering as missing glyphs. The template does not yet provide fonts for every writing system or emoji.

The renderer uses the Node filesystem. Vercel must include `api/_lib/fonts/*.ttf` in the `/api/member-cv` function through `functions["api/member-cv.ts"].includeFiles`. The project root is the runtime working directory. Noto Sans is a server fallback.

## Template fonts

The supplied reference uses Lexend Light/Medium and navy #00007a. Current exports and previews use the homepage Helix blue #002EC4, as approved in F-17. HelixCV-Light/Medium/Bold.ttf are static weight 300/500/700 derivatives of the official Lexend variable font. The derivative family is renamed Helix CV Sans to avoid reserved font names. Copyright and OFL 1.1 are retained in Lexend-OFL.txt. Created with FontTools 4.60.2 varLib.instancer; no project dependency added. Original font downloaded 2026-10-07 from https://raw.githubusercontent.com/google/fonts/main/ofl/lexend/Lexend%5Bwght%5D.ttf, license https://raw.githubusercontent.com/google/fonts/main/ofl/lexend/OFL.txt. Existing Noto Sans provides fallback glyphs for previously supported Greek/Cyrillic text in PDFs.

## Browser preview

The CV preview uses full WOFF2 copies of the three Helix CV Sans weights in [src/features/MemberCV/fonts](../../../src/features/MemberCV/fonts). Both PDF renderers still use the original TrueType files. The WOFF2 files carry the same glyphs and license as the originals.

After changing a template font, regenerate its browser copy with FontTools 4.60.2 and Brotli. Run this from the repository root.

```sh
for weight in Light Medium Bold; do
  python3 -m fontTools.ttLib.woff2 compress "api/_lib/fonts/HelixCV-$weight.ttf" -o "src/features/MemberCV/fonts/HelixCV-$weight.woff2"
done
```
