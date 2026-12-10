/**
 * What each marketing campaign brought (D2-09). Pure. The counts are of the contacts that arrived in the window; the
 * cost of one contact, trial or enrolment divides the cost of the campaign by everything it ever brought, because the
 * cost is not split by period. It is an estimate unless it comes from a payment voucher of the cash book.
 */
export interface MarketingCampaign {
  readonly id: number;
  readonly ten: string;
  /** The money spent, or null when unknown (or not this caller's to see whole). */
  readonly chiPhi: number | null;
}

export interface MarketingLead {
  readonly chienDichId: number | null;
  /** `YYYY-MM-DD`. */
  readonly ngayTao: string;
  /** A trial lesson was booked. */
  readonly hocThu: boolean;
  readonly dangKy: boolean;
}

export interface MarketingRow {
  chienDichId: number | null;
  ten: string;
  lead: number;
  hocThu: number;
  dangKy: number;
  chiPhi: number | null;
  chiPhiMoiLead: number | null;
  chiPhiMoiHocThu: number | null;
  chiPhiMoiDangKy: number | null;
}

/** The name of the row of the contacts no campaign claims. */
export const CHUA_QUY_KET = 'Chưa quy kết';

const per = (cost: number | null, count: number): number | null =>
  cost === null || count === 0 ? null : Math.round(cost / count);

export function computePerformance(
  campaigns: readonly MarketingCampaign[],
  leads: readonly MarketingLead[],
  from: string,
): MarketingRow[] {
  const known = new Set(campaigns.map((campaign) => campaign.id));
  // A contact of a campaign this caller does not see counts with the unclaimed ones.
  const claimed = leads.map((lead) =>
    lead.chienDichId !== null && known.has(lead.chienDichId)
      ? lead
      : { ...lead, chienDichId: null },
  );
  const row = (
    chienDichId: number | null,
    ten: string,
    chiPhi: number | null,
  ): MarketingRow => {
    const all = claimed.filter((lead) => lead.chienDichId === chienDichId);
    const inWindow = all.filter((lead) => lead.ngayTao >= from);
    return {
      chienDichId,
      ten,
      lead: inWindow.length,
      hocThu: inWindow.filter((lead) => lead.hocThu).length,
      dangKy: inWindow.filter((lead) => lead.dangKy).length,
      chiPhi,
      chiPhiMoiLead: per(chiPhi, all.length),
      chiPhiMoiHocThu: per(chiPhi, all.filter((lead) => lead.hocThu).length),
      chiPhiMoiDangKy: per(chiPhi, all.filter((lead) => lead.dangKy).length),
    };
  };
  return [
    ...campaigns.map((campaign) =>
      row(campaign.id, campaign.ten, campaign.chiPhi),
    ),
    row(null, CHUA_QUY_KET, null),
  ];
}
