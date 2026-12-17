// Song pages (_includes/lyrics.html) and the songbook (songbook.html). Chords are written inline in the lyrics as [Am]
// or [LAm] (_includes/lyrics-text.html). Song pages: show/hide, transpose, and ABC / Do Re Mi notation, which defaults
// to the song's language (`lang` in its front matter): ABC for English, Do Re Mi otherwise; show/hide, and a visitor's
// notation per default, are remembered. The songbook: every song in its language's notation, or all in one.
// A song with an original key (`key` in its front matter, the key its chords are written in) names it next to the
// chords; it stays the same when transposing. Chords are named in their key: the song's, or from a key change on, a
// line [key: LA] in the lyrics that never shows.
// The PDF button prints the sheet (_sass/components/_sheet.scss), with chords or lyrics only (#pdf-dialog).
(function () {
  var controls = document.querySelector('.song-controls'); // chord controls (not on songs without chords)
  var pdfButton = document.getElementById('song-pdf');
  var book = !!document.querySelector('.songbook');
  var toggle = document.getElementById('chords-toggle'); // only on song pages with chords
  var stepsLabel = document.getElementById('chord-steps');
  var keyNote = document.getElementById('key-note');
  var notationNote = document.querySelector('[data-lang][data-abc][data-doremi]'); // the songbook's note on notation
  var dialog = document.getElementById('pdf-dialog');

  // A note: a syllable (DO, Do) or a letter (C), then an optional accidental (#, b, or songbook-style s).
  // "Fadd9"/"Faug" are F chords, not Fa; "sus" is never a sharp.
  var NOTE = /(?:(DO|Do|RE|Re|MI|Mi|FA|Fa|SOL|Sol|LA|La|SI|Si)(?!dd|ug)|([A-G]))(#|b|s(?!us))?/g;
  var LETTERS = 'CDEFGAB', SYLLABLES = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], NATURAL = [0, 2, 4, 5, 7, 9, 11];
  var SHARPS = 'C C# D D# E F F# G G# A A# B'.split(' '), FLATS = 'C Db D Eb E F Gb G Ab A Bb B'.split(' ');
  var FIND = new RegExp(NOTE.source); // the first note
  var TONIC = 'CDDEEFFGAABB'; // the letter of the major key on each pitch, spelled the usual way: Db, Eb, F#, Ab, Bb

  // A written note: its letter (0 = C … 6 = B) and pitch (0 = C … 11 = B).
  function parse(syllable, letter, accidental) {
    var i = syllable ? SYLLABLES.indexOf(syllable[0] + syllable.slice(1).toLowerCase()) : LETTERS.indexOf(letter);
    return { letter: i, pitch: (NATURAL[i] + (accidental === 'b' ? 11 : accidental ? 1 : 0)) % 12 };
  }

  // A key written like a chord (SIb, DOsm, F#m) as the major scale its chords are named in: for a minor key, its
  // relative major's (C#m: E).
  function scaleOf(key) {
    var m = FIND.exec(key), note = parse(m[1], m[2], m[3]);
    return /^m(?!aj)/.test(key.slice(m.index + m[0].length))
      ? { letter: (note.letter + 2) % 7, pitch: (note.pitch + 3) % 12 } : note;
  }

  // One song's lyrics, prepared once. Each chord's key is the song's (`key` in its front matter, else its first chord),
  // or that of the last key change before it, [key: LA], which is taken out (with its line, if it has one to itself).
  // A line of only chords (an instrumental part) shows and hides with the chords, with the blank line after it; a word
  // with chords never breaks at a chord when a long line wraps, and its chords wrap along with it. The song's default
  // notation comes from its language.
  function Song(lyrics) {
    var key = lyrics.dataset.key || '', keys = [];
    lyrics.innerHTML = lyrics.innerHTML
      .replace(/<span class="chord">([^<]*)<\/span>/g, function (span, text) {
        var change = /^\s*key:\s*(.*?)\s*$/i.exec(text);
        if (change) {
          if (FIND.test(change[1])) key = change[1];
          return '\0'; // taken out next
        }
        if (!key && FIND.test(text)) key = text;
        keys.push(key);
        return span;
      })
      .replace(/^[ \t]*\0[ \t]*\n|\0/gm, '')
      .replace(/^(?:[ \t]*<span class="chord">[^<]*<\/span>)+[ \t]*(?:\n|$)\n*/gm, '<span class="chord-line">$&</span>')
      .replace(/(?:[^\s<>]|<span class="chord">[^<]*<\/span>)+/g, function (word) {
        var chordsOnly = /^(?:<span class="chord">[^<]*<\/span>)+$/.test(word);
        return word.indexOf('<span') < 0 || chordsOnly ? word : '<span class="chord-word">' + word + '</span>';
      });
    var chords = [].slice.call(lyrics.querySelectorAll('.chord'));
    return {
      lyrics: lyrics,
      chords: chords,
      original: chords.map(function (chord) { return chord.textContent; }),
      scales: keys.map(function (key) { return key ? scaleOf(key) : { letter: 0, pitch: 0 }; }),
      notation: !lyrics.lang || /^en/i.test(lyrics.lang) ? 'abc' : 'doremi',
      originalKey: lyrics.dataset.key || ''
    };
  }

  var songs = [].map.call(document.querySelectorAll('.lyrics'), Song);
  var saved = book ? null : 'chord-notation-' + songs[0].notation; // song pages remember a choice per default
  var shown = book || (!!toggle && load('chords') === 'on');
  var notation = book ? 'lang' : load(saved) || songs[0].notation, steps = 0; // 'lang': each song its own default

  function spell(letter, p, as) {
    var accidental = (p - NATURAL[letter] + 18) % 12 - 6;
    var name = LETTERS[letter] + (accidental > 0 ? '#' : accidental < 0 ? 'b' : '');
    if (Math.abs(accidental) > 1 || /^(E#|B#|Cb|Fb)$/.test(name)) name = (accidental > 0 ? SHARPS : FLATS)[p];
    return as === 'doremi' ? SYLLABLES[LETTERS.indexOf(name[0])] + name.slice(1) : name;
  }

  // A note on pitch p, named in a key (the letter and pitch of its major scale): as in the scale when the scale has it;
  // if not, flat for a major chord (Bb, Eb, Ab: borrowed chords) and sharp for a minor one (C#m, F#m, G#m), but F# in
  // keys without flats, and Ebm, Bbm in keys without sharps.
  function nameIn(p, scale, minor, as) {
    var degree = NATURAL.indexOf((p - scale.pitch + 12) % 12);
    if (degree >= 0) return spell((scale.letter + degree) % 7, p, as);
    var tonic = spell(scale.letter, scale.pitch), flat = /b|^F$/.test(tonic), sharp = !flat && tonic !== 'C';
    var named = (minor ? (p === 3 || p === 10) && !sharp : p !== 6 || flat) ? FLATS[p] : SHARPS[p];
    return spell(LETTERS.indexOf(named[0]), p, as);
  }

  // Every chord is named from its sound in its key, however it was written. As written, a key keeps its spelling
  // (a section in C# stays in C#); transposed, it is spelled the usual way (Bb, not A#).
  function spellChords(song) {
    var as = notation === 'lang' ? song.notation : notation;
    song.chords.forEach(function (chord, i) {
      var pitch = (song.scales[i].pitch + steps + 12) % 12;
      var scale = { pitch: pitch, letter: steps ? LETTERS.indexOf(TONIC[pitch]) : song.scales[i].letter };
      chord.textContent = song.original[i].replace(NOTE, function (m, syllable, letter, accidental, at, text) {
        var p = (parse(syllable, letter, accidental).pitch + steps + 12) % 12;
        return nameIn(p, scale, /^(?:m(?!aj)|dim|[º°])/.test(text.slice(at + m.length)), as);
      });
    });
  }

  // The original key, spelled as written, in the notation shown ("Bb" or "Sib"); transposing leaves it as it is.
  function keyName(song) {
    var as = notation === 'lang' ? song.notation : notation;
    return song.originalKey.replace(NOTE, function (m, syllable, letter, accidental) {
      var note = parse(syllable, letter, accidental);
      return spell(note.letter, note.pitch, as);
    });
  }

  function showChords(on) {
    songs.forEach(function (song) { song.lyrics.classList.toggle('show-chords', on); });
  }

  function render() {
    songs.forEach(spellChords);
    songs.forEach(function (song) { // printed above the chords (_sheet.scss)
      if (song.originalKey) song.lyrics.dataset.keyNote = 'Original key: ' + keyName(song);
    });
    if (keyNote) keyNote.textContent = keyName(songs[0]);
    showChords(shown);
    if (controls) {
      controls.classList.toggle('show-chords', shown);
      controls.querySelectorAll('[data-notation]').forEach(function (b) { press(b, b.dataset.notation === notation); });
    }
    if (stepsLabel) stepsLabel.textContent = steps > 0 ? '+' + steps : steps < 0 ? '−' + -steps : '0';
    if (toggle) toggle.textContent = shown ? toggle.dataset.hide : toggle.dataset.show; // the label says what it does
    if (notationNote) notationNote.textContent = notationNote.dataset[notation];
    if (shown && !book) layout(); // the songbook's songs are only laid out when printed
  }

  function press(button, on) {
    button.classList.toggle('special', on);
    button.setAttribute('aria-pressed', on);
  }

  // Chords sit above the text, so two close together could overlap: push the later one right. Every chord is
  // measured first and only then moved (moving one never moves another), so even the whole songbook takes one pass.
  function layout() {
    var range = document.createRange(), chords = [], prev;
    songs.forEach(function (song) {
      if (song.lyrics.classList.contains('show-chords')) chords.push.apply(chords, song.chords);
    });
    if (!chords.length) return;
    var gap = parseFloat(getComputedStyle(songs[0].lyrics).fontSize) / 2;
    chords.forEach(function (chord) { chord.style.left = ''; });
    var boxes = chords.map(function (chord) {
      range.selectNodeContents(chord); // the chord's text, which overflows its zero-width box
      return range.getBoundingClientRect();
    });
    boxes.forEach(function (box, i) {
      var left = box.left;
      if (prev && Math.abs(box.top - prev.top) < 1 && left < prev.right + gap) {
        left = prev.right + gap;
        chords[i].style.left = left - box.left + 'px';
      }
      prev = { top: box.top, right: left + box.width };
    });
  }

  function load(name) { try { return localStorage.getItem(name); } catch (e) { return null; } }
  function save(name, value) { try { localStorage.setItem(name, value); } catch (e) {} }

  // The sheet: its font (Jost), QR codes for the links, and the `printing` layout (_sheet.scss), which is set on
  // screen too while printing so the chords are measured and placed for the printed page. With songs that have
  // chords the PDF button asks "with chords or lyrics only?"; the browser's own print uses the page as shown.
  var printChords = null;

  function printSheet(withChords) {
    printChords = withChords;
    var fonts = document.fonts ? ['300 1em Jost', '400 1em Jost', 'italic 400 1em Jost', '600 1em Jost'] : [];
    var print = function () { window.print(); };
    Promise.all(fonts.map(function (font) { return document.fonts.load(font); })).then(print, print);
  }

  function drawQRCodes() {
    if (typeof qrcode !== 'function') return;
    document.querySelectorAll('[data-qr]:empty').forEach(function (box) {
      var qr = qrcode(0, 'M');
      qr.addData(box.dataset.qr);
      qr.make();
      box.innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
    });
  }

  window.addEventListener('beforeprint', function () {
    document.body.classList.add('printing');
    drawQRCodes();
    showChords(printChords === null ? shown : printChords);
    layout();
  });
  window.addEventListener('afterprint', function () {
    document.body.classList.remove('printing');
    printChords = null;
    showChords(shown); // back to what the page showed
    if (shown && !book) layout();
  });

  if (dialog) {
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); }); // the backdrop
    dialog.addEventListener('close', function () {
      if (dialog.returnValue) printSheet(dialog.returnValue === 'chords');
      dialog.returnValue = '';
    });
  }

  pdfButton.addEventListener('click', function () {
    if (dialog && dialog.showModal) dialog.showModal();
    else printSheet(null);
  });
  pdfButton.hidden = false;

  if (controls) {
    controls.addEventListener('click', function (e) {
      var button = e.target.closest('button');
      if (!button) return;
      if (button === toggle) save('chords', (shown = !shown) ? 'on' : 'off');
      else if (button.dataset.step) steps = (steps + Number(button.dataset.step)) % 12;
      else if (button.dataset.notation) {
        notation = button.dataset.notation;
        if (saved) save(saved, notation);
      }
      render();
    });
    controls.hidden = false;
  }
  window.addEventListener('resize', function () { if (shown && !book) layout(); });
  render();
})();
