"""Estimate the jobs BLS withholds for confidentiality in the QCEW county file (used by profiles/add_industries.py and
briefs/build_briefs.py).

For each area and ownership:
  1. Published 4-digit cells are used as they are.
  2. Where BLS publishes the total of an industry sector (levels 54 and 74, in files built by build_qcew.py rolling), the
     sector is set to that total.
  3. Jobs still missing from the ownership total are spread over the withheld 4-digit cells of the sectors with no published
     total, in proportion to those industries' jobs in a reference area (the state, or the nation).
  4. What is left (e.g. unclassified employers) is spread in proportion, so the area adds up to its published total.
Without sector rows in the file, step 2 is skipped."""
import csv, gzip
from collections import defaultdict

SECTOR = {'32': '31', '33': '31', '45': '44', '49': '48'}
def sector(code):
    """First two digits, with the sectors that span several codes (31-33, 44-45, 48-49) under the first."""
    return SECTOR.get(code[:2], code[:2])

class Qcew:
    def __init__(self, path, cat):
        """cat(ownership, naics) -> the caller's industry, or None to leave the cell out. It must give one answer per sector."""
        self.cat = cat
        self.d4 = defaultdict(lambda: defaultdict(float))    # area -> (own, naics4) -> published jobs
        self.supp = defaultdict(lambda: defaultdict(list))   # area -> own -> withheld naics4 cells
        self.sect = defaultdict(lambda: defaultdict(dict))   # area -> own -> sector -> published total
        self.owntot = defaultdict(dict); self.alltot = {}
        with gzip.open(path, 'rt') as f:
            for r in csv.DictReader(f):
                a, own, lvl, n = r['area_fips'], r['own_code'], r['agglvl_code'], r['industry_code']
                v = float(r['annual_avg_emplvl'] or 0)
                if lvl in ('50', '70'): self.alltot[a] = v
                elif lvl in ('51', '71'): self.owntot[a][own] = v
                elif lvl in ('54', '74'):
                    if r['disclosure_code'] != 'N': self.sect[a][own][sector(n)] = v
                elif lvl in ('56', '76') and cat(own, n):
                    if r['disclosure_code'] == 'N': self.supp[a][own].append(n)
                    else: self.d4[a][(own, n)] += v
        self.nat4 = defaultdict(float)
        for a in list(self.d4):
            if a.endswith('000'):
                for k, v in self.d4[a].items(): self.nat4[k] += v
        self.natjobs = sum(v for a, v in self.alltot.items() if a.endswith('000'))

    def fill(self, area, ref4, scale=1.0):
        """Jobs by industry in an area. ref4: (own, naics4) -> jobs in the reference area; scale: its size relative to the nation."""
        cat, out = self.cat, defaultdict(float)
        cells = defaultdict(list)
        for (own, n), v in self.d4[area].items(): cells[own].append((n, v))
        for own in ('1', '2', '3', '5'):
            d = defaultdict(float); s_ = 0.0; shown = defaultdict(float)
            for n, v in cells[own]: d[cat(own, n)] += v; shown[sector(n)] += v
            s_ = sum(d.values()); t = max(self.owntot[area].get(own, 0), s_)
            for k, v in d.items(): out[k] += v
            gap = t - s_; pub = self.sect[area][own]
            for s, v in pub.items():
                add = max(0.0, v - shown[s]); gap -= add
                if cat(own, s): out[cat(own, s)] += add
            if gap <= 0.5: continue
            w = defaultdict(float)
            for n in self.supp[area][own]:
                if sector(n) not in pub: w[cat(own, n)] += ref4.get((own, n), 0) or self.nat4.get((own, n), 0) * scale or 1.0
            if not w and not pub:   # nothing marked withheld: spread like the reference ownership mix
                for (o, n), v in ref4.items():
                    if o == own: w[cat(o, n)] += v
            wt = sum(w.values())
            for k, v in w.items(): out[k] += gap * v / wt
        tot = sum(out.values()); rest = self.alltot.get(area, 0) - tot
        if tot and (rest > 0.5 or (rest < -0.5 and any(self.sect[area].values()))):
            for k in list(out): out[k] += rest * out[k] / tot
        return out
