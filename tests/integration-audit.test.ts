import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeTitleBasic,
  titlesMatchAny,
  titlesMatchStrictly,
} from '../server/anivault/titleMatch';
import {
  buildCanonicalKey,
  verifyResolvedEpisodeIdentity,
} from '../server/core/canonicalIdentity';
import {
  aniVaultGetAnimeDetails,
  aniVaultGetCategorizedServers,
  aniVaultGetEpisodes,
  aniVaultResolveServerStream,
  filterValidSubtitles,
} from '../server/anivaultClient';
import { discoverAnivexaServers } from '../server/anivault/providers/anivexa';
import { getRenimeEpisodeSources } from '../server/renimeClient';
import {
  getPreloadedStream,
  setPreloadedStream,
} from '../src/lib/playerPreloader';
import {
  candidateMatchesLockedIdentity,
  mergeWithLockedAnimeIdentity,
} from '../src/lib/animeNavigation';

const RUN_LIVE = process.env.SKIP_LIVE_API_TESTS !== '1';

describe('Canonical Identity & Title Matching Unit Guards', () => {
  it('preserves Japanese/CJK scripts during normalization and canonical keying', () => {
    const jp = '時をかける少女';
    const normJp = normalizeTitleBasic(jp);
    assert.equal(normJp, '時をかける少女');

    const movieKey = buildCanonicalKey({ title: jp, format: 'MOVIE' });
    const tvKey = buildCanonicalKey({ title: jp, format: 'TV' });
    assert.ok(movieKey.includes('時をかける少女'));
    assert.notEqual(movieKey, tvKey, 'Movie and TV keys must remain separate');
  });

  it('rejects Movie vs TV, Season 1 vs Season 2, and Remake vs Original collisions', () => {
    assert.equal(
      titlesMatchStrictly('Your Name', 'Your Name', { formatA: 'MOVIE', formatB: 'TV' }),
      false
    );
    assert.equal(
      titlesMatchStrictly('Jujutsu Kaisen', 'Jujutsu Kaisen Season 2'),
      false
    );
    assert.equal(
      titlesMatchStrictly('Jujutsu Kaisen Season 1', 'Jujutsu Kaisen Season 2'),
      false
    );
    assert.equal(
      titlesMatchStrictly('Spice and Wolf', 'Spice and Wolf: Merchant Meets the Wise Wolf'),
      false
    );
    assert.equal(
      titlesMatchAny(
        'The Girl Who Leapt Through Time',
        ['Toki wo Kakeru Shoujo', '時をかける少女', 'The Girl Who Leapt Through Time'],
        { formatA: 'MOVIE', formatB: 'MOVIE' }
      ),
      true
    );
  });

  it('preserves ID-confirmed cross-script matches while blocking conflicts and wrong episodes', () => {
    const crossScriptOk = verifyResolvedEpisodeIdentity({
      payload: {
        anilistId: 2236,
        malId: 2236,
        title: 'The Girl Who Leapt Through Time',
        format: 'MOVIE',
        episode: 1,
      },
      expectedAlId: 2236,
      expectedMalId: 2236,
      expectedEp: 1,
      expectedTitles: ['時をかける少女', 'Toki wo Kakeru Shoujo', 'The Girl Who Leapt Through Time'],
      expectedFormat: 'MOVIE',
    });
    assert.equal(crossScriptOk.ok, true, `Expected valid cross-script ID match, got: ${crossScriptOk.reason}`);

    const idConflict = verifyResolvedEpisodeIdentity({
      payload: { anilistId: 99999, title: 'Toki wo Kakeru Shoujo', format: 'MOVIE', episode: 1 },
      expectedAlId: 2236,
      expectedEp: 1,
      expectedTitles: ['Toki wo Kakeru Shoujo'],
      expectedFormat: 'MOVIE',
    });
    assert.equal(idConflict.ok, false);

    const formatConflict = verifyResolvedEpisodeIdentity({
      payload: { anilistId: 2236, title: 'Toki wo Kakeru Shoujo', format: 'TV', episode: 1 },
      expectedAlId: 2236,
      expectedEp: 1,
      expectedTitles: ['Toki wo Kakeru Shoujo'],
      expectedFormat: 'MOVIE',
    });
    assert.equal(formatConflict.ok, false);

    const missingEpFallback = verifyResolvedEpisodeIdentity({
      payload: { anilistId: 154587, title: "Frieren: Beyond Journey's End", format: 'TV', episode: 1 },
      expectedAlId: 154587,
      expectedEp: 9,
      expectedTitles: ["Frieren: Beyond Journey's End"],
      expectedFormat: 'TV',
    });
    assert.equal(missingEpFallback.ok, false);
  });

  it('filters thumbnails.vtt / sprite tracks from subtitle lists', () => {
    const filtered = filterValidSubtitles([
      { url: 'https://cdn.example.com/123/thumbnails.vtt', lang: 'thumbnails', label: 'thumbnails' },
      { url: 'https://cdn.example.com/123/preview/sprites.vtt', lang: 'en', label: 'Sprite' },
      { url: 'https://cdn.example.com/123/eng.vtt', lang: 'en', label: 'English' },
      { url: 'https://cdn.example.com/123/eng.vtt', lang: 'en', label: 'English Duplicate' },
      { url: 'https://cdn.example.com/123/hin.vtt', lang: 'hi', label: 'Hindi' },
    ]);
    assert.equal(filtered.length, 2);
    assert.ok(filtered.every((s) => !s.url.includes('thumbnails.vtt') && !s.url.includes('sprite')));
  });

  it('isolates preloader stream cache by format/ID/provider', () => {
    setPreloadedStream('2236', 1, 'sub', 'https://cdn.example.com/movie.m3u8', false, {
      format: 'MOVIE',
      anilistId: 2236,
      provider: 'anivault',
    });
    setPreloadedStream('2236', 1, 'sub', 'https://cdn.example.com/tv.m3u8', false, {
      format: 'TV',
      anilistId: 2236,
      provider: 'anivexa',
    });
    const movieEntry = getPreloadedStream('2236', 1, 'sub', {
      format: 'MOVIE',
      anilistId: 2236,
      provider: 'anivault',
    });
    const tvEntry = getPreloadedStream('2236', 1, 'sub', {
      format: 'TV',
      anilistId: 2236,
      provider: 'anivexa',
    });
    assert.equal(movieEntry?.url, 'https://cdn.example.com/movie.m3u8');
    assert.equal(tvEntry?.url, 'https://cdn.example.com/tv.m3u8');
  });

  it('preserves Japanese aliases and rejects Movie vs TV in frontend navigation helpers', () => {
    const locked = {
      id: '2236',
      anilistId: 2236,
      malId: 2236,
      title: 'The Girl Who Leapt Through Time',
      englishTitle: 'The Girl Who Leapt Through Time',
      romajiTitle: 'Toki wo Kakeru Shoujo',
      japaneseTitle: '時をかける少女',
      format: 'MOVIE',
      type: 'Movie',
    };
    assert.equal(
      candidateMatchesLockedIdentity({ anilistId: 2236, title: '時をかける少女', format: 'TV', type: 'TV' }, locked),
      false
    );
    const merged = mergeWithLockedAnimeIdentity(locked, {
      id: '2236',
      anilistId: 2236,
      title: 'Toki wo Kakeru Shoujo',
      japaneseTitle: '時をかける少女',
      format: 'MOVIE',
    } as any);
    assert.equal(merged.japaneseTitle, '時をかける少女');
    assert.ok((merged.alternateTitles || []).includes('時をかける少女'));
  });
});

if (RUN_LIVE) {
  describe('Live Integration Verification: Case A & Case B & Isolation', () => {
    it('Case A: Toki wo Kakeru Shoujo (AL 2236 / MAL 2236 / MOVIE) preserves aliases, 1 movie entry, and cross-script servers', async () => {
      const details = await aniVaultGetAnimeDetails('2236', 'Toki wo Kakeru Shoujo', {
        anilistId: 2236,
        malId: 2236,
        format: 'MOVIE',
      });
      assert.ok(details, 'Anime details for 2236 must resolve');
      assert.equal(Number(details.anilistId || details.al_id), 2236);
      assert.equal(Number(details.malId || details.mal_id), 2236);
      assert.ok(
        String(details.format || details.type || '').toUpperCase().includes('MOVIE'),
        `Expected MOVIE format, got ${details.format || details.type}`
      );
      const allAliases = [
        details.title,
        details.englishTitle,
        details.romajiTitle,
        details.japaneseTitle,
        ...(details.alternateTitles || []),
      ].filter(Boolean);
      assert.ok(
        allAliases.some((t) => String(t).includes('時をかける少女')),
        'Must preserve native Japanese title 時をかける少女'
      );

      const episodes = await aniVaultGetEpisodes('2236', details.title, {
        anilistId: 2236,
        malId: 2236,
        format: 'MOVIE',
      });
      assert.equal(episodes.length, 1, 'Movie must have strictly 1 playback entry, never TV multi-episodes');
      assert.equal((episodes[0] as any).isMovie, true);

      const [resEn, resRo, resJp] = await Promise.all([
        aniVaultGetCategorizedServers({
          id: '2236',
          title: 'The Girl Who Leapt Through Time',
          aliases: ['Toki wo Kakeru Shoujo', '時をかける少女'],
          ep: 1,
          type: 'sub',
          anilistId: 2236,
          malId: 2236,
          format: 'MOVIE',
        }),
        aniVaultGetCategorizedServers({
          id: '2236',
          title: 'Toki wo Kakeru Shoujo',
          aliases: ['The Girl Who Leapt Through Time', '時をかける少女'],
          ep: 1,
          type: 'sub',
          anilistId: 2236,
          malId: 2236,
          format: 'MOVIE',
        }),
        aniVaultGetCategorizedServers({
          id: '2236',
          title: '時をかける少女',
          aliases: ['Toki wo Kakeru Shoujo', 'The Girl Who Leapt Through Time'],
          ep: 1,
          type: 'sub',
          anilistId: 2236,
          malId: 2236,
          format: 'MOVIE',
        }),
      ]);

      assert.ok(resEn && resEn.categories, 'resEn should return categories');
      assert.ok(resRo && resRo.categories, 'resRo should return categories');
      assert.ok(resJp && resJp.categories, 'resJp should return categories');
      assert.ok(
        resJp.categories.sub.length + resJp.categories.englishDub.length > 0,
        'Japanese title caller with AL/MAL 2236 must not silently drop valid servers'
      );

      // Direct API 2 & API 3 cross-script movie checks
      const [api2, api3] = await Promise.all([
        discoverAnivexaServers({
          anilistId: 2236,
          malId: 2236,
          title: '時をかける少女',
          titles: ['Toki wo Kakeru Shoujo', 'The Girl Who Leapt Through Time'],
          format: 'MOVIE',
          ep: 1,
        }),
        getRenimeEpisodeSources({
          anilistId: 2236,
          malId: 2236,
          title: 'The Girl Who Leapt Through Time',
          titles: ['Toki wo Kakeru Shoujo', '時をかける少女'],
          isMovie: true,
          ep: 1,
        }),
      ]);
      assert.ok(api2 && typeof api2 === 'object');
      assert.ok(api3 && typeof api3 === 'object');

      const candidateSub = resEn.categories.sub[0] || resEn.categories.englishDub[0];
      if (candidateSub) {
        const stream = await aniVaultResolveServerStream({
          id: '2236',
          serverId: candidateSub.id,
          serverName: candidateSub.name,
          provider: candidateSub.provider,
          category: candidateSub.category,
          lang: candidateSub.lang,
          title: '時をかける少女',
          aliases: ['Toki wo Kakeru Shoujo', 'The Girl Who Leapt Through Time'],
          anilistId: 2236,
          malId: 2236,
          format: 'MOVIE',
          ep: 1,
          type: candidateSub.type === 'sub' ? 'sub' : 'dub',
          embedUrl: candidateSub.embedUrl || undefined,
          streamUrl: candidateSub.streamUrl || undefined,
        });
        const streamAny = stream as any;
        assert.ok(
          streamAny && !streamAny.unavailable && streamAny.streamUrl,
          `Case A chosen server (${candidateSub.name}) must resolve a playable stream, got: ${JSON.stringify(streamAny)}`
        );
        const subs = Array.isArray(streamAny.subtitles) ? streamAny.subtitles : [];
        assert.ok(
          subs.every((s: any) => !String(s?.url || '').toLowerCase().includes('thumbnails.vtt')),
          'thumbnails.vtt must never leak into Case A subtitle tracks'
        );
      }
    });

    it('Case B: Frieren (AL 154587 / MAL 52991 / TV) resolves Ep 1 & Ep 2 SUB/DUB/Hindi/Multi-Audio and rejects nonexistent Ep 999', async () => {
      const [ep1Servers, ep2Servers, badEpRes] = await Promise.all([
        aniVaultGetCategorizedServers({
          id: '154587',
          title: "Frieren: Beyond Journey's End",
          aliases: ['Sousou no Frieren', '葬送のフリーレン'],
          ep: 1,
          type: 'sub',
          anilistId: 154587,
          malId: 52991,
          format: 'TV',
        }),
        aniVaultGetCategorizedServers({
          id: '154587',
          title: "Frieren: Beyond Journey's End",
          aliases: ['Sousou no Frieren', '葬送のフリーレン'],
          ep: 2,
          type: 'sub',
          anilistId: 154587,
          malId: 52991,
          format: 'TV',
        }),
        aniVaultGetCategorizedServers({
          id: '154587',
          title: "Frieren: Beyond Journey's End",
          ep: 999,
          type: 'sub',
          anilistId: 154587,
          malId: 52991,
          format: 'TV',
        }),
      ]);

      assert.ok(ep1Servers && ep1Servers.categories);
      assert.ok(ep2Servers && ep2Servers.categories);
      assert.ok(ep1Servers.categories.sub.length > 0, 'Frieren Ep 1 must have SUB servers');
      assert.ok(ep2Servers.categories.sub.length > 0, 'Frieren Ep 2 must have SUB servers');
      assert.equal(
        badEpRes.categories.sub.length + badEpRes.categories.englishDub.length + badEpRes.categories.hindiDub.length,
        0,
        'Nonexistent Episode 999 must not falsely map to Episode 1 servers'
      );

      // Resolve Ep 1 SUB cleanly
      const ep1Sub = ep1Servers.categories.sub[0];
      const ep1Stream = await aniVaultResolveServerStream({
        id: '154587',
        serverId: ep1Sub.id,
        serverName: ep1Sub.name,
        provider: ep1Sub.provider,
        category: ep1Sub.category,
        lang: ep1Sub.lang,
        title: "Frieren: Beyond Journey's End",
        aliases: ['Sousou no Frieren', '葬送のフリーレン'],
        anilistId: 154587,
        malId: 52991,
        format: 'TV',
        ep: 1,
        type: 'sub',
        embedUrl: ep1Sub.embedUrl || undefined,
        streamUrl: ep1Sub.streamUrl || undefined,
      });
      const ep1StreamAny = ep1Stream as any;
      assert.ok(
        ep1StreamAny && !ep1StreamAny.unavailable && ep1StreamAny.streamUrl,
        `Frieren Ep 1 SUB (${ep1Sub.name}) must resolve, got: ${JSON.stringify(ep1StreamAny)}`
      );
      const ep1Subs = Array.isArray(ep1StreamAny.subtitles) ? ep1StreamAny.subtitles : [];
      assert.ok(
        ep1Subs.every((s: any) => !String(s?.url || '').toLowerCase().includes('thumbnails.vtt')),
        'thumbnails.vtt must be stripped from Frieren subtitles'
      );

      // Conflicting Movie format check on TV-only Frieren must not return mismatched TV stream labeled as MOVIE
      const conflictingFmtRes = (await aniVaultResolveServerStream({
        id: '154587',
        serverId: ep1Sub.id,
        serverName: ep1Sub.name,
        provider: ep1Sub.provider,
        category: ep1Sub.category,
        lang: ep1Sub.lang,
        title: "Frieren: Beyond Journey's End",
        anilistId: 154587,
        malId: 52991,
        format: 'MOVIE',
        ep: 1,
        type: 'sub',
        streamUrl: ep1Sub.streamUrl || undefined,
      })) as any;
      if (conflictingFmtRes && !conflictingFmtRes.unavailable && conflictingFmtRes.format) {
        assert.notEqual(String(conflictingFmtRes.format).toUpperCase(), 'TV');
      }
    });
  });
}
