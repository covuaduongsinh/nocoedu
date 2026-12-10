import { boardSvgDataUrl, replayPuzzle, splitMoves } from '@nocoedu/edu-chess';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Label } from '#components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs';

import { TextField } from '../form-parts.js';
import { useRequest } from '../kit.js';
import { useUrlState } from '../url-state.js';
import { useHomework } from './btvn-on.js';
import { GiveHomework, HomeworkTab } from './btvn.js';
import { draftOf, newDraft, type ExerciseDraft } from './draft.js';
import { ExerciseEditor } from './exercise-editor.js';
import { ImportExercises } from './import-csv.js';
import { ImportLichess } from './lichess.js';
import { PrintWorksheet } from './in-phieu/dialog.js';
import { SetEditor } from './set-editor.js';
import { SkillField } from './skill-field.js';
import { skillLabel, useSkills } from './skills.js';
import type { Exercise, ExerciseList, ExerciseSet, SetList } from './types.js';

const PAGE = 25;

/** The position the student sees and who solves it, worked out on the page from what the list holds. */
function studentView(exercise: Exercise): {
  fen: string;
  player: 'white' | 'black';
} {
  const replay = replayPuzzle({
    fen: exercise.fen,
    setupMove: exercise.nuocMoDau,
    solution: splitMoves(exercise.loiGiai),
  });
  return replay.ok
    ? { fen: replay.startFen, player: replay.player }
    : { fen: exercise.fen, player: 'white' };
}

function Pager(props: {
  readonly page: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(props.total / PAGE));
  if (pages <= 1) return null;
  return (
    <div className='mt-3 flex items-center justify-end gap-2 text-sm'>
      <Button
        size='sm'
        variant='outline'
        disabled={props.page <= 1}
        onClick={() => props.onPage(props.page - 1)}
      >
        {t('edu.baiTapCo.previous')}
      </Button>
      <span className='tabular-nums'>
        {props.page}/{pages}
      </span>
      <Button
        size='sm'
        variant='outline'
        disabled={props.page >= pages}
        onClick={() => props.onPage(props.page + 1)}
      >
        {t('edu.baiTapCo.next')}
      </Button>
    </div>
  );
}

/**
 * The chess exercise library (D3-05b): exercises with a position and a solution, and sets of them tied to a skill of the
 * curriculum. A coach's exercise or set is private until shared; only its author changes it. Writing happens in the
 * editors; this page lists, filters and opens them.
 */
export default function BaiTapCoPage(): ReactElement {
  const { t } = useTranslation();
  const { can: canManage } = useCan({
    resource: { type: 'composite', id: 'edu.baiTapCo' },
    action: 'manage',
  });
  const url = useUrlState({
    tab: 'bai',
    tim: '',
    kyNang: '',
    cuaToi: '',
    an: '',
  });
  const { tab, tim, kyNang, cuaToi, an } = url.values;
  const { skills, available: skillsAvailable } = useSkills();
  const skillName = (id: number | null): string => {
    const skill = id === null ? undefined : skills.find((s) => s.id === id);
    return skill ? skillLabel(skill) : '—';
  };
  const [draft, setDraft] = useState<ExerciseDraft>();
  const [setOpen, setSetOpen] = useState<{ set?: ExerciseSet }>();
  const [printSet, setPrintSet] = useState<number>();
  // Homework by link (D3-06) shows only when the server has it on and the caller may see it.
  const homework = useHomework();
  const showHomework = tab === 'btvn' && homework.on;
  const [giveSet, setGiveSet] = useState<ExerciseSet>();

  const filters = {
    ...(tim ? { tim } : {}),
    ...(kyNang ? { kyNangId: Number(kyNang) } : {}),
    cuaToi: cuaToi === '1',
    an: an === '1',
    trang: url.page,
    limit: PAGE,
  };
  // One list at a time: the exercises or the sets, with the same filters.
  const list = useRequest<Partial<ExerciseList & SetList>>(
    tab === 'bo' ? '/boBaiTap/danhSach' : '/baiTapCo/danhSach',
    filters,
  );
  const ready = list.result.state === 'ready' ? list.result.data : undefined;
  const exerciseRows = ready?.baiTap ?? [];
  const setRows = ready?.boBaiTap ?? [];
  const failed = list.result.state === 'error';

  return (
    <PageContainer>
      <PageHeader
        title={t('edu.baiTapCo.title')}
        description={t('edu.baiTapCo.description')}
      />
      <div className='mb-3 flex flex-wrap items-end justify-between gap-3'>
        <Tabs
          value={tab}
          onValueChange={(value) => url.set({ tab: String(value) })}
        >
          <TabsList>
            <TabsTrigger value='bai'>
              {t('edu.baiTapCo.tabExercises')}
            </TabsTrigger>
            <TabsTrigger value='bo'>{t('edu.baiTapCo.tabSets')}</TabsTrigger>
            {homework.on ? (
              <TabsTrigger value='btvn'>{t('edu.btvn.tab')}</TabsTrigger>
            ) : null}
          </TabsList>
        </Tabs>
        {canManage && !showHomework ? (
          <div className='flex flex-wrap gap-2'>
            {tab === 'bai' ? (
              <>
                <ImportLichess
                  skills={skills}
                  skillsAvailable={skillsAvailable}
                  onImported={list.reload}
                />
                <ImportExercises onImported={list.reload} />
                <Button onClick={() => setDraft(newDraft())}>
                  {t('edu.baiTapCo.create')}
                </Button>
              </>
            ) : (
              <Button onClick={() => setSetOpen({})}>
                {t('edu.baiTapCo.set.create')}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <div
        className={
          showHomework ? 'hidden' : 'mb-3 flex flex-wrap items-end gap-3'
        }
      >
        <div className='w-56'>
          <TextField
            id='btc-tim'
            label={t('edu.baiTapCo.search')}
            value={tim}
            onChange={(value) => url.set({ tim: value })}
          />
        </div>
        {skillsAvailable ? (
          <div className='w-72'>
            <SkillField
              id='btc-loc-ky-nang'
              label={t('edu.baiTapCo.skill')}
              skills={skills}
              value={kyNang}
              emptyLabel={t('edu.baiTapCo.anySkill')}
              onChange={(value) => url.set({ kyNang: value })}
            />
          </div>
        ) : null}
        <div className='flex items-center gap-2 pb-1.5'>
          <Checkbox
            id='btc-cua-toi'
            checked={cuaToi === '1'}
            onCheckedChange={(checked) =>
              url.set({ cuaToi: checked === true ? '1' : '' })
            }
          />
          <Label htmlFor='btc-cua-toi' className='text-sm'>
            {t('edu.baiTapCo.onlyMine')}
          </Label>
        </div>
        {canManage ? (
          <div className='flex items-center gap-2 pb-1.5'>
            <Checkbox
              id='btc-an'
              checked={an === '1'}
              onCheckedChange={(checked) =>
                url.set({ an: checked === true ? '1' : '' })
              }
            />
            <Label htmlFor='btc-an' className='text-sm'>
              {t('edu.baiTapCo.showHidden')}
            </Label>
          </div>
        ) : null}
      </div>
      {failed && !showHomework ? (
        <p role='alert' className='mb-3 text-sm text-destructive'>
          {t('edu.baiTapCo.loadFailed')}
        </p>
      ) : null}

      {showHomework ? (
        <HomeworkTab canManage={homework.canManage} />
      ) : tab !== 'bo' ? (
        <>
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='w-20'>
                    {t('edu.baiTapCo.position')}
                  </TableHead>
                  <TableHead>{t('edu.baiTapCo.name')}</TableHead>
                  <TableHead>{t('edu.baiTapCo.toMove')}</TableHead>
                  <TableHead>{t('edu.baiTapCo.skill')}</TableHead>
                  <TableHead className='text-right'>
                    {t('edu.baiTapCo.rating')}
                  </TableHead>
                  <TableHead>{t('edu.baiTapCo.sharing')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {exerciseRows.map((exercise) => {
                  const view = studentView(exercise);
                  return (
                    <TableRow key={exercise.id}>
                      <TableCell>
                        <img
                          src={boardSvgDataUrl({
                            fen: view.fen,
                            orientation: view.player,
                            palette: 'classic',
                            coordinates: false,
                            size: 64,
                          })}
                          alt=''
                          className='size-16'
                        />
                      </TableCell>
                      <TableCell className='font-medium'>
                        {exercise.ten}
                      </TableCell>
                      <TableCell>
                        {view.player === 'white'
                          ? t('edu.baiTapCo.whiteToMove')
                          : t('edu.baiTapCo.blackToMove')}
                      </TableCell>
                      <TableCell>{skillName(exercise.kyNangId)}</TableCell>
                      <TableCell className='text-right tabular-nums'>
                        {exercise.doKho ?? '—'}
                      </TableCell>
                      <TableCell>
                        {exercise.chiaSe
                          ? t('edu.baiTapCo.shared')
                          : t('edu.baiTapCo.private')}
                      </TableCell>
                      <TableCell className='text-right'>
                        <Button
                          size='sm'
                          variant='outline'
                          aria-label={t(
                            exercise.coTheSua && canManage
                              ? 'edu.baiTapCo.editOne'
                              : 'edu.baiTapCo.viewOne',
                            { name: exercise.ten },
                          )}
                          onClick={() =>
                            setDraft({
                              ...draftOf(exercise),
                              coTheSua: exercise.coTheSua && canManage,
                            })
                          }
                        >
                          {exercise.coTheSua && canManage
                            ? t('edu.baiTapCo.edit')
                            : t('edu.baiTapCo.view')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {ready && exerciseRows.length === 0 ? (
            <p className='mt-3 text-sm text-muted-foreground'>
              {t('edu.baiTapCo.empty')}
            </p>
          ) : null}
          <Pager
            page={url.page}
            total={ready?.tong ?? 0}
            onPage={url.setPage}
          />
        </>
      ) : (
        <>
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('edu.baiTapCo.set.name')}</TableHead>
                  <TableHead>{t('edu.baiTapCo.skill')}</TableHead>
                  <TableHead className='text-right'>
                    {t('edu.baiTapCo.set.count')}
                  </TableHead>
                  <TableHead>{t('edu.baiTapCo.sharing')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {setRows.map((set) => (
                  <TableRow key={set.id}>
                    <TableCell className='font-medium'>{set.ten}</TableCell>
                    <TableCell>{skillName(set.kyNangId)}</TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {set.soBai}
                    </TableCell>
                    <TableCell>
                      {set.chiaSe
                        ? t('edu.baiTapCo.shared')
                        : t('edu.baiTapCo.private')}
                    </TableCell>
                    <TableCell className='text-right'>
                      <div className='flex justify-end gap-2'>
                        <Button
                          size='sm'
                          variant='outline'
                          disabled={set.soBai === 0}
                          aria-label={t('edu.baiTapCo.print.openOne', {
                            name: set.ten,
                          })}
                          onClick={() => setPrintSet(set.id)}
                        >
                          {t('edu.baiTapCo.print.open')}
                        </Button>
                        {homework.canManage && set.soBai > 0 ? (
                          <Button
                            size='sm'
                            variant='outline'
                            aria-label={t('edu.btvn.giveOne', {
                              name: set.ten,
                            })}
                            onClick={() => setGiveSet(set)}
                          >
                            {t('edu.btvn.give')}
                          </Button>
                        ) : null}
                        {set.coTheSua && canManage ? (
                          <Button
                            size='sm'
                            variant='outline'
                            aria-label={t('edu.baiTapCo.editOne', {
                              name: set.ten,
                            })}
                            onClick={() => setSetOpen({ set })}
                          >
                            {t('edu.baiTapCo.edit')}
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {ready && setRows.length === 0 ? (
            <p className='mt-3 text-sm text-muted-foreground'>
              {t('edu.baiTapCo.set.none')}
            </p>
          ) : null}
          <Pager
            page={url.page}
            total={ready?.tong ?? 0}
            onPage={url.setPage}
          />
        </>
      )}

      {draft ? (
        <ExerciseEditor
          draft={draft}
          skills={skills}
          skillsAvailable={skillsAvailable}
          onClose={() => setDraft(undefined)}
          onSaved={list.reload}
        />
      ) : null}
      {setOpen ? (
        <SetEditor
          {...(setOpen.set ? { set: setOpen.set } : {})}
          skills={skills}
          skillsAvailable={skillsAvailable}
          onClose={() => setSetOpen(undefined)}
          onSaved={list.reload}
        />
      ) : null}
      {printSet === undefined ? null : (
        <PrintWorksheet
          setId={printSet}
          onClose={() => setPrintSet(undefined)}
        />
      )}
      {giveSet ? (
        <GiveHomework
          setId={giveSet.id}
          setName={giveSet.ten}
          onClose={() => setGiveSet(undefined)}
        />
      ) : null}
    </PageContainer>
  );
}
