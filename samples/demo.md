# Markdown Reader — documento di prova

Testo con **grassetto**, *corsivo*, ~~barrato~~ e `codice inline`. Cerca la parola alfa e Alfa.

## Elenchi

- uno
  - annidato
- [x] attività fatta
- [ ] attività da fare

## Tabella

| Formato | Esito |
|---------|-------|
| MP4     | sì    |

> Una citazione.

```rust
fn main() { println!("solo testo, mai eseguito"); }
```

## Immagini locali

![PNG](media/pic.png) ![WebP](media/pic.webp)

![GIF animata](media/anim.gif)

## Video locali

![mp4 h264/aac](media/clip-h264-aac.mp4)

![mkv h264/aac](media/clip-h264-aac.mkv)

![avi h264/mp3](media/clip-h264-mp3.avi)

![avi mpeg4/mp3](media/clip-mpeg4-mp3.avi)

![webm vp9](media/clip-vp9-opus.webm)

![mp4 h265](media/clip-h265-aac.mp4)

## Sicurezza

<script>document.title = "HACKED"</script>
<img src="x" onerror="document.title='HACKED'">
[link js](javascript:alert(1)) — [link web](https://example.com) — [altro doc](second.md)

![svg bloccato](https://example.com/a.svg)
![locale interno](http://127.0.0.1/a.png)
