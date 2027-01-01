import { queryGeneric } from 'convex/server';
import { DESA_LIST, type ConvexCategory } from './lib/constants.ts';

export const get = queryGeneric({
  args: {},
  handler: async (ctx) => {
    const targets = await ctx.db.query('villageTargets').collect();
    const activities = await ctx.db.query('activities').collect();

    const tahun = targets[0]?.tahun || new Date().getFullYear();
    const tSum: Record<ConvexCategory, number> = {
      masyarakat: 0,
      instansi: 0,
      sekolah: 0,
      pondok: 0,
    };
    for (const t of targets) {
      tSum.masyarakat += Number(t.targetMasyarakat || 0);
      tSum.instansi += Number(t.targetInstansi || 0);
      tSum.sekolah += Number(t.targetSekolah || 0);
      tSum.pondok += Number(t.targetPondok || 0);
    }

    const totalTarget = tSum.masyarakat + tSum.instansi + tSum.sekolah + tSum.pondok;
    const hadirMap: Record<ConvexCategory, number> = {
      masyarakat: 0,
      instansi: 0,
      sekolah: 0,
      pondok: 0,
    };
    const countMap: Record<ConvexCategory, number> = {
      masyarakat: 0,
      instansi: 0,
      sekolah: 0,
      pondok: 0,
    };
    const desaSet = new Set<string>();
    let totalHadir = 0;

    for (const a of activities) {
      const k = a.kategori as ConvexCategory;
      const h = Number(a.pesertaHadir || 0);
      totalHadir += h;
      desaSet.add(String(a.desa));
      if (k in hadirMap) {
        hadirMap[k] += h;
        countMap[k] += 1;
      }
    }

    const labels: Record<ConvexCategory, string> = {
      masyarakat: 'CKG Masyarakat',
      instansi: 'CKG Instansi',
      sekolah: 'CKG Sekolah',
      pondok: 'CKG Pondok',
    };

    const categories = (['masyarakat', 'instansi', 'sekolah', 'pondok'] as const).map((key) => {
      const target = tSum[key];
      const hadir = hadirMap[key];
      return {
        key,
        label: labels[key],
        target,
        hadir,
        kegiatan: countMap[key],
        pct: target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0,
      };
    });

    return {
      tahun,
      totalTarget,
      totalHadir,
      pct: totalTarget > 0 ? Math.round((totalHadir / totalTarget) * 1000) / 10 : 0,
      totalKegiatan: activities.length,
      desaAktif: desaSet.size,
      totalDesa: DESA_LIST.length,
      categories,
    };
  },
});
