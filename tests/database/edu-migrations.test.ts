import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

describeMigration('202611090001_create_edu_tables', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    for (const name of [
      'eduCoSo',
      'eduCoSoQuanLy',
      'eduLop',
      'eduLopLich',
      'eduHocVien',
      'eduHocVienLenCap',
      'eduPhuHuynh',
      'eduHocVienPhuHuynh',
      'eduDongY',
      'eduBuoiHoc',
      'eduDiemDanh',
      'eduGoiHoc',
      'eduThanhToan',
      'eduSoDuNhatKy',
      'eduNhanXetThang',
      'eduXuatDuLieuNhatKy',
    ]) {
      await expectCollection(name).toExist();
    }
    await expectCollection('eduHocVien').toHaveField('namSinh', {
      nullable: false,
    });
    await expectCollection('eduHocVien').toHaveIndex(['ma'], { unique: true });

    // A branch defaults to "an excused absence is not deducted", written as a real boolean.
    await connection.query
      .insertInto('eduCoSo')
      .values({ ma: 'CS-MAU', ten: 'Cơ sở Mẫu' })
      .execute();
    const row = await connection.query
      .selectFrom('eduCoSo')
      .select(['truBuoiVangCoPhep', 'trangThai'])
      .where('ma', '=', 'CS-MAU')
      .executeTakeFirstOrThrow();
    expect(Boolean(row.truBuoiVangCoPhep)).toBe(false);
    expect(row.trangThai).toBe('hoat_dong');
    await expect(
      connection.query
        .insertInto('eduCoSo')
        .values({ ma: 'CS-MAU', ten: 'Trùng mã' })
        .execute(),
    ).rejects.toThrow();
    await connection.query
      .deleteFrom('eduCoSo')
      .where('ma', '=', 'CS-MAU')
      .execute();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduCoSo').not.toExist();
    await expectCollection('eduXuatDuLieuNhatKy').not.toExist();
  },
});

describeMigration('202611090003_edu_buoi_hoc_rule_snapshot', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHoc').toHaveField('truVangCoPhep', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHoc').toExist();
    await expectCollection('eduBuoiHoc').not.toHaveField('truVangCoPhep');
  },
});

describeMigration('202611100001_edu_lark_mapping', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    for (const name of [
      'eduCoSo',
      'eduLop',
      'eduLopLich',
      'eduHocVien',
      'eduPhuHuynh',
      'eduGoiHoc',
      'eduBuoiHoc',
      'eduDiemDanh',
    ]) {
      await expectCollection(name).toHaveField('externalId', {
        nullable: true,
      });
      await expectCollection(name).toHaveIndex(['externalId'], {
        unique: true,
      });
    }
    await expectCollection('eduHocVien').toHaveField('externalCode');
    await expectCollection('eduHocVien').toHaveField('ngaySinh', {
      nullable: true,
    });
    await expectCollection('eduPhuHuynh').toHaveField('email');
    await expectCollection('eduBuoiHoc').toHaveField('keHoachDay');
    await expectCollection('eduDiemDanh').toHaveField('yThucDiem');
    await expectCollection('eduDiemDanh').toHaveField('tinhVaoSoDu', {
      nullable: false,
    });
    await expectCollection('eduGoiHoc').toHaveField('loai', {
      nullable: false,
    });

    // Rows without an external id never collide; two rows with the same one do.
    await connection.query
      .insertInto('eduCoSo')
      .values([
        { ma: 'CS-A', ten: 'Cơ sở A' },
        { ma: 'CS-B', ten: 'Cơ sở B' },
      ])
      .execute();
    await connection.query
      .insertInto('eduCoSo')
      .values({ ma: 'CS-C', ten: 'Cơ sở C', externalId: 'lark:coSo:C' })
      .execute();
    await expect(
      connection.query
        .insertInto('eduCoSo')
        .values({ ma: 'CS-D', ten: 'Cơ sở D', externalId: 'lark:coSo:C' })
        .execute(),
    ).rejects.toThrow();
    await connection.query
      .deleteFrom('eduCoSo')
      .where('ma', 'in', ['CS-A', 'CS-B', 'CS-C'])
      .execute();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduCoSo').toExist();
    await expectCollection('eduCoSo').not.toHaveField('externalId');
    await expectCollection('eduDiemDanh').not.toHaveField('tinhVaoSoDu');
    await expectCollection('eduGoiHoc').not.toHaveField('loai');
  },
});

describeMigration('202611100002_edu_nhap_lark', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    await expectCollection('eduNhapLarkNhatKy').toExist();
    await expectCollection('eduNhapLarkNhatKy').toHaveField('trangThai', {
      nullable: false,
    });
    await expectCollection('eduBuoiHoc').toHaveField('truVangKhongPhep', {
      nullable: true,
    });
    // A log row keeps its totals as JSON; an old session has no fixed setting yet.
    await connection.query
      .insertInto('eduNhapLarkNhatKy')
      .values({
        batDauLuc: new Date(),
        nguoiChayId: 'user-mau',
        trangThai: 'thanh_cong',
        tongKet: { hocVien: { tao: 1 } },
      })
      .execute();
    const row = await connection.query
      .selectFrom('eduNhapLarkNhatKy')
      .select(['tongKet', 'ketThucLuc'])
      .executeTakeFirstOrThrow();
    expect(row.ketThucLuc).toBeNull();
    expect(row.tongKet).toEqual({ hocVien: { tao: 1 } });
    await connection.query
      .deleteFrom('eduNhapLarkNhatKy')
      .allowAllRows()
      .execute();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduNhapLarkNhatKy').not.toExist();
    await expectCollection('eduBuoiHoc').toExist();
    await expectCollection('eduBuoiHoc').not.toHaveField('truVangKhongPhep');
    // The column added by the previous migration stays.
    await expectCollection('eduBuoiHoc').toHaveField('truVangCoPhep');
  },
});

describeMigration('202611130001_edu_thanh_toan_external_id', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduThanhToan').toHaveField('externalId', {
      nullable: true,
    });
    await expectCollection('eduThanhToan').toHaveIndex(['externalId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduThanhToan').toExist();
    await expectCollection('eduThanhToan').not.toHaveField('externalId');
  },
});

describeMigration('202611130002_create_edu_sach', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    await expectCollection('eduSach').toHaveField('kyHieu', {
      nullable: false,
    });
    await expectCollection('eduSach').toHaveIndex(['kyHieu'], { unique: true });
    await expectCollection('eduSach').toHaveIndex(['externalId'], {
      unique: true,
    });
    await connection.query
      .insertInto('eduSach')
      .values({ kyHieu: 'MAU1', ten: 'Sách Mẫu 1' })
      .execute();
    await expect(
      connection.query
        .insertInto('eduSach')
        .values({ kyHieu: 'MAU1', ten: 'Sách Mẫu khác' })
        .execute(),
    ).rejects.toThrow();
    await connection.query.deleteFrom('eduSach').allowAllRows().execute();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduSach').not.toExist();
  },
});

describeMigration('202611140001_create_edu_phat_sach', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduPhatSach').toHaveField('hocVienId', {
      nullable: false,
    });
    await expectCollection('eduPhatSach').toHaveField('tienSach', {
      nullable: false,
    });
    await expectCollection('eduPhatSach').toHaveIndex(['externalId'], {
      unique: true,
    });
    await expectCollection('eduPhatSach').toHaveIndex(['hocVienId', 'ngay']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduPhatSach').not.toExist();
  },
});

describeMigration('202611140003_create_edu_nop_sach', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduNopSach').toHaveField('soTien', {
      nullable: false,
    });
    await expectCollection('eduNopSach').toHaveIndex(['externalId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduNopSach').not.toExist();
  },
});

describeMigration('202611140004_create_edu_lien_he', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLienHe').toHaveField('hoTen', {
      nullable: false,
    });
    await expectCollection('eduLienHe').toHaveField('coSoId', {
      nullable: false,
    });
    await expectCollection('eduLienHe').toHaveIndex(['coSoId', 'trangThai']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLienHe').not.toExist();
  },
});

describeMigration('202611140005_create_edu_ho_so_gv', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduHoSoGv').toHaveField('thuLaoMotBuoi', {
      nullable: false,
    });
    await expectCollection('eduHoSoGv').toHaveIndex(['userId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduHoSoGv').not.toExist();
  },
});

describeMigration('202611140006_edu_thanh_toan_goi_hoc_nullable', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduThanhToan').toHaveField('goiHocId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduThanhToan').toHaveField('goiHocId', {
      nullable: false,
    });
  },
});

describeMigration('202611140007_create_edu_sach_hoc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduSachHoc').toHaveField('trangThai', {
      nullable: false,
    });
    await expectCollection('eduSachHoc').toHaveIndex(['hocVienId', 'sachId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduSachHoc').not.toExist();
  },
});

describeMigration('202611180001_edu_diem_danh_hoc_vien_index', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDiemDanh').toHaveIndex(['hocVienId']);
    // The unique pair that already existed is untouched.
    await expectCollection('eduDiemDanh').toHaveIndex(
      ['buoiHocId', 'hocVienId'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDiemDanh').toExist();
    await expectCollection('eduDiemDanh').not.toHaveIndex(['hocVienId']);
    await expectCollection('eduDiemDanh').toHaveIndex(
      ['buoiHocId', 'hocVienId'],
      { unique: true },
    );
  },
});

describeMigration('202611180002_create_edu_lop_nhom', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    await expectCollection('eduLopNhom').toExist();
    await expectCollection('eduLopNhom').toHaveIndex(['lopId', 'ten'], {
      unique: true,
    });
    await expectCollection('eduHocVien').toHaveField('nhomId', {
      nullable: true,
    });
    await expectCollection('eduHocVien').toHaveIndex(['nhomId']);
    await expectCollection('eduHocVienChuyenNhom').toHaveField('hocVienId', {
      nullable: false,
    });
    await expectCollection('eduHocVienChuyenNhom').toHaveIndex(['hocVienId']);

    // A name is unique inside a class, and a name may repeat in another class.
    const q = connection.query;
    await q
      .insertInto('eduCoSo')
      .values({ ma: 'CS-NH', ten: 'Cơ sở Mẫu' })
      .execute();
    const coSo = await q
      .selectFrom('eduCoSo')
      .select('id')
      .where('ma', '=', 'CS-NH')
      .executeTakeFirstOrThrow();
    for (const ma of ['L-NH1', 'L-NH2']) {
      await q
        .insertInto('eduLop')
        .values({
          ma,
          ten: `Lớp ${ma}`,
          coSoId: coSo.id,
          levelKey: 'tot',
          levelOrder: 1,
        })
        .execute();
    }
    const lops = await q
      .selectFrom('eduLop')
      .select('id')
      .where('ma', 'in', ['L-NH1', 'L-NH2'])
      .execute();
    const [first, second] = lops.map((lop) => Number(lop.id)) as [
      number,
      number,
    ];
    await q
      .insertInto('eduLopNhom')
      .values({ lopId: first, ten: 'Nhóm A' })
      .execute();
    await q
      .insertInto('eduLopNhom')
      .values({ lopId: second, ten: 'Nhóm A' })
      .execute();
    await expect(
      q
        .insertInto('eduLopNhom')
        .values({ lopId: first, ten: 'Nhóm A' })
        .execute(),
    ).rejects.toThrow();
    const group = await q
      .selectFrom('eduLopNhom')
      .select(['trangThai', 'thuTu'])
      .where('lopId', '=', first)
      .executeTakeFirstOrThrow();
    expect(group).toMatchObject({ trangThai: 'hoat_dong', thuTu: 0 });
    // The check runs again after the migration is rolled back and applied once more: leave nothing behind.
    await q.deleteFrom('eduLopNhom').allowAllRows().execute();
    await q.deleteFrom('eduLop').where('coSoId', '=', coSo.id).execute();
    await q.deleteFrom('eduCoSo').where('id', '=', coSo.id).execute();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLopNhom').not.toExist();
    await expectCollection('eduHocVienChuyenNhom').not.toExist();
    await expectCollection('eduHocVien').toExist();
    await expectCollection('eduHocVien').not.toHaveField('nhomId');
  },
});

describeMigration('202611180004_create_edu_kien_thuc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    for (const name of [
      'eduChuDe',
      'eduKyNang',
      'eduBuoiHocKyNang',
      'eduHocVienKyNang',
    ]) {
      await expectCollection(name).toExist();
    }
    // Nothing is seeded: the head coach loads the curriculum from a CSV file.
    for (const name of ['eduChuDe', 'eduKyNang']) {
      expect(
        await connection.query.selectFrom(name).select('id').execute(),
      ).toHaveLength(0);
    }
    await expectCollection('eduChuDe').toHaveIndex(['ma'], { unique: true });
    await expectCollection('eduKyNang').toHaveIndex(['ma'], { unique: true });
    await expectCollection('eduHocVienKyNang').toHaveIndex(
      ['hocVienId', 'kyNangId'],
      { unique: true },
    );
    await expectCollection('eduBuoiHocKyNang').toHaveField('nhomId', {
      nullable: true,
    });

    // A topic, a skill and its state; a code and a (student, skill) pair are taken once.
    await connection.query
      .insertInto('eduChuDe')
      .values({ levelKey: 'tot', ma: 'CD-MAU', ten: 'Chủ đề Mẫu' })
      .execute();
    const topic = await connection.query
      .selectFrom('eduChuDe')
      .select(['id', 'thuTu', 'trangThai'])
      .where('ma', '=', 'CD-MAU')
      .executeTakeFirstOrThrow();
    expect(Number(topic.thuTu)).toBe(0);
    expect(topic.trangThai).toBe('hoat_dong');
    await expect(
      connection.query
        .insertInto('eduChuDe')
        .values({ levelKey: 'ma', ma: 'CD-MAU', ten: 'Trùng mã' })
        .execute(),
    ).rejects.toThrow();
    await connection.query
      .insertInto('eduKyNang')
      .values({ chuDeId: Number(topic.id), ma: 'KN-MAU', ten: 'Kỹ năng Mẫu' })
      .execute();
    const skill = await connection.query
      .selectFrom('eduKyNang')
      .select('id')
      .where('ma', '=', 'KN-MAU')
      .executeTakeFirstOrThrow();
    await expect(
      connection.query
        .insertInto('eduKyNang')
        .values({ chuDeId: 999_999, ma: 'KN-LAC', ten: 'Chủ đề không có' })
        .execute(),
    ).rejects.toThrow();
    await connection.query
      .insertInto('eduCoSo')
      .values({ ma: 'CS-KT', ten: 'Cơ sở Mẫu' })
      .execute();
    const branch = await connection.query
      .selectFrom('eduCoSo')
      .select('id')
      .where('ma', '=', 'CS-KT')
      .executeTakeFirstOrThrow();
    await connection.query
      .insertInto('eduHocVien')
      .values({
        ma: 'HS-KT',
        hoTen: 'Học viên Mẫu 01',
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        coSoId: Number(branch.id),
      })
      .execute();
    const student = await connection.query
      .selectFrom('eduHocVien')
      .select('id')
      .where('ma', '=', 'HS-KT')
      .executeTakeFirstOrThrow();
    const state = {
      hocVienId: Number(student.id),
      kyNangId: Number(skill.id),
      mucDo: 'da_hoc',
      nguon: 'buoi_hoc',
      capNhatLuc: new Date('2026-11-02T10:00:00.000Z'),
    };
    await connection.query
      .insertInto('eduHocVienKyNang')
      .values(state)
      .execute();
    await expect(
      connection.query.insertInto('eduHocVienKyNang').values(state).execute(),
    ).rejects.toThrow();
    // The check runs again after the roll back: leave the students and branches as they were.
    await connection.query
      .deleteFrom('eduHocVienKyNang')
      .allowAllRows()
      .execute();
    await connection.query
      .deleteFrom('eduHocVien')
      .where('ma', '=', 'HS-KT')
      .execute();
    await connection.query
      .deleteFrom('eduCoSo')
      .where('ma', '=', 'CS-KT')
      .execute();
  },
  down: async ({ expectCollection }) => {
    for (const name of [
      'eduChuDe',
      'eduKyNang',
      'eduBuoiHocKyNang',
      'eduHocVienKyNang',
    ]) {
      await expectCollection(name).not.toExist();
    }
    // The tables the knowledge system points at are untouched.
    await expectCollection('eduHocVien').toExist();
    await expectCollection('eduBuoiHoc').toExist();
    await expectCollection('eduLopNhom').toExist();
  },
});

describeMigration('202611200001_edu_co_so_tru_vang_khong_phep', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduCoSo').toHaveField('truVangKhongPhepTuNgay', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    // The branch keeps its other setting.
    await expectCollection('eduCoSo').toHaveField('truBuoiVangCoPhep', {
      nullable: false,
    });
  },
});

describeMigration('202612090001_create_edu_so_quy', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const name of ['eduQuy', 'eduSoQuy', 'eduBoDem'])
      await expectCollection(name).toExist();
    // A voucher number and an automatic source can each be used once.
    await expectCollection('eduSoQuy').toHaveIndex(['tienTo', 'soThuTu'], {
      unique: true,
    });
    await expectCollection('eduSoQuy').toHaveIndex(['nguon', 'nguonId'], {
      unique: true,
    });
    await expectCollection('eduSoQuy').toHaveIndex(['soChungTu'], {
      unique: true,
    });
    await expectCollection('eduBoDem').toHaveIndex(['khoa'], { unique: true });
    // A fund of every branch (a bank account) has no branch.
    await expectCollection('eduQuy').toHaveField('coSoId', { nullable: true });
  },
  down: async ({ expectCollection }) => {
    for (const name of ['eduQuy', 'eduSoQuy', 'eduBoDem'])
      await expectCollection(name).not.toExist();
    await expectCollection('eduCoSo').toExist();
  },
});

describeMigration('202612090002_create_edu_khoa_thang', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduKhoaThang').toExist();
    // A month is closed once at a time.
    await expectCollection('eduKhoaThang').toHaveIndex(['thang'], {
      unique: true,
    });
    // A month that was never reopened has no reopening data.
    await expectCollection('eduKhoaThang').toHaveField('moLuc', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduKhoaThang').not.toExist();
    await expectCollection('eduSoQuy').toExist();
  },
});

describeMigration('202612090003_create_edu_bang_gia', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBangGia').toExist();
    // One price per package and starting day.
    await expectCollection('eduBangGia').toHaveIndex(['soBuoi', 'tuNgay'], {
      unique: true,
    });
    // A package sold keeps what it was sold with; the old rows have none of it.
    for (const field of ['bangGiaId', 'tienSach', 'qua', 'giaTriQua'])
      await expectCollection('eduGoiHoc').toHaveField(field, {
        nullable: true,
      });
    await expectCollection('eduGoiHoc').toHaveField('giaNgoaiBang', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBangGia').not.toExist();
    await expectCollection('eduGoiHoc').not.toHaveField('giaNgoaiBang');
  },
});

describeMigration('202612090004_edu_thanh_toan_huy', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    // The receipt number is empty for old payments and unique for the new ones.
    await expectCollection('eduThanhToan').toHaveField('soPhieu', {
      nullable: true,
    });
    await expectCollection('eduThanhToan').toHaveIndex(['soPhieu'], {
      unique: true,
    });
    // Every old payment stays in force.
    await expectCollection('eduThanhToan').toHaveField('trangThai', {
      nullable: false,
    });
    for (const field of ['lyDoHuy', 'huyBoiId', 'huyLuc'])
      await expectCollection('eduThanhToan').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduThanhToan').toExist();
    await expectCollection('eduThanhToan').not.toHaveField('soPhieu');
    await expectCollection('eduThanhToan').not.toHaveField('trangThai');
  },
});

describeMigration('202611190001_create_edu_phieu_bao', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduPhieuBao').toExist();
    // A term that is a manual adjustment has no package.
    await expectCollection('eduPhieuBao').toHaveField('goiHocId', {
      nullable: true,
    });
    await expectCollection('eduPhieuBao').toHaveField('ngay', {
      nullable: false,
    });
    await expectCollection('eduPhieuBao').toHaveIndex(['hocVienId', 'ngay']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduPhieuBao').not.toExist();
    // The tables the marks point at are untouched.
    await expectCollection('eduHocVien').toExist();
    await expectCollection('eduGoiHoc').toExist();
  },
});

describeMigration('202611180005_create_edu_kiem_tra', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    for (const name of [
      'eduBaiKiemTra',
      'eduBaiKiemTraKyNang',
      'eduKetQuaKiemTra',
    ]) {
      await expectCollection(name).toExist();
    }
    await expectCollection('eduBaiKiemTraKyNang').toHaveIndex(
      ['baiKiemTraId', 'kyNangId'],
      { unique: true },
    );
    await expectCollection('eduKetQuaKiemTra').toHaveIndex(
      ['baiKiemTraId', 'hocVienId', 'kyNangId'],
      { unique: true },
    );
    await expectCollection('eduKetQuaKiemTra').toHaveIndex(['hocVienId']);
    await expectCollection('eduBaiKiemTra').toHaveIndex(['lopId']);
    await expectCollection('eduBaiKiemTra').toHaveField('chotLuc', {
      nullable: true,
    });

    // A branch, a class, a student and a skill to point at.
    const q = connection.query;
    await q
      .insertInto('eduCoSo')
      .values({ ma: 'CS-KTR', ten: 'Cơ sở Mẫu' })
      .execute();
    const branch = Number(
      (
        await q
          .selectFrom('eduCoSo')
          .select('id')
          .where('ma', '=', 'CS-KTR')
          .executeTakeFirstOrThrow()
      ).id,
    );
    await q
      .insertInto('eduLop')
      .values({
        ma: 'L-KTR',
        ten: 'Lớp Mẫu',
        coSoId: branch,
        levelKey: 'tot',
        levelOrder: 1,
      })
      .execute();
    const lop = Number(
      (
        await q
          .selectFrom('eduLop')
          .select('id')
          .where('ma', '=', 'L-KTR')
          .executeTakeFirstOrThrow()
      ).id,
    );
    await q
      .insertInto('eduHocVien')
      .values({
        ma: 'HS-KTR',
        hoTen: 'Học viên Mẫu 01',
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        lopId: lop,
        coSoId: branch,
      })
      .execute();
    const student = Number(
      (
        await q
          .selectFrom('eduHocVien')
          .select('id')
          .where('ma', '=', 'HS-KTR')
          .executeTakeFirstOrThrow()
      ).id,
    );
    await q
      .insertInto('eduChuDe')
      .values({ levelKey: 'tot', ma: 'CD-KTR', ten: 'Chủ đề Mẫu' })
      .execute();
    const topic = Number(
      (
        await q
          .selectFrom('eduChuDe')
          .select('id')
          .where('ma', '=', 'CD-KTR')
          .executeTakeFirstOrThrow()
      ).id,
    );
    await q
      .insertInto('eduKyNang')
      .values({ chuDeId: topic, ma: 'KN-KTR', ten: 'Kỹ năng Mẫu' })
      .execute();
    const skill = Number(
      (
        await q
          .selectFrom('eduKyNang')
          .select('id')
          .where('ma', '=', 'KN-KTR')
          .executeTakeFirstOrThrow()
      ).id,
    );

    // A test starts as a draft with no closing time; its skills and marks are unique per test.
    await q
      .insertInto('eduBaiKiemTra')
      .values({
        ten: 'Bài kiểm tra Mẫu',
        loai: 'len_cap',
        levelKey: 'tot',
        lopId: lop,
        coSoId: branch,
        ngay: '2026-11-18',
        diemDat: 70,
        createdAt: new Date('2026-11-18T03:00:00.000Z'),
      })
      .execute();
    const test = await q
      .selectFrom('eduBaiKiemTra')
      .select(['id', 'trangThai', 'chotLuc'])
      .where('lopId', '=', lop)
      .executeTakeFirstOrThrow();
    expect(test.trangThai).toBe('nhap');
    expect(test.chotLuc).toBeNull();
    const testId = Number(test.id);
    await q
      .insertInto('eduBaiKiemTraKyNang')
      .values({ baiKiemTraId: testId, kyNangId: skill, diemToiDa: 10 })
      .execute();
    await expect(
      q
        .insertInto('eduBaiKiemTraKyNang')
        .values({ baiKiemTraId: testId, kyNangId: skill, diemToiDa: 5 })
        .execute(),
    ).rejects.toThrow();
    const mark = {
      baiKiemTraId: testId,
      hocVienId: student,
      kyNangId: skill,
      diem: 8,
      capNhatLuc: new Date('2026-11-18T04:00:00.000Z'),
    };
    await q.insertInto('eduKetQuaKiemTra').values(mark).execute();
    await expect(
      q.insertInto('eduKetQuaKiemTra').values(mark).execute(),
    ).rejects.toThrow();
    // A mark of a test or a skill that does not exist is refused.
    await expect(
      q
        .insertInto('eduKetQuaKiemTra')
        .values({ ...mark, baiKiemTraId: 999_999 })
        .execute(),
    ).rejects.toThrow();
    await expect(
      q
        .insertInto('eduBaiKiemTraKyNang')
        .values({ baiKiemTraId: testId, kyNangId: 999_999, diemToiDa: 1 })
        .execute(),
    ).rejects.toThrow();

    // The check runs again after the roll back: leave nothing behind.
    await q.deleteFrom('eduKetQuaKiemTra').allowAllRows().execute();
    await q.deleteFrom('eduBaiKiemTraKyNang').allowAllRows().execute();
    await q.deleteFrom('eduBaiKiemTra').allowAllRows().execute();
    await q.deleteFrom('eduKyNang').where('id', '=', skill).execute();
    await q.deleteFrom('eduChuDe').where('id', '=', topic).execute();
    await q.deleteFrom('eduHocVien').where('id', '=', student).execute();
    await q.deleteFrom('eduLop').where('id', '=', lop).execute();
    await q.deleteFrom('eduCoSo').where('id', '=', branch).execute();
  },
  down: async ({ expectCollection }) => {
    for (const name of [
      'eduBaiKiemTra',
      'eduBaiKiemTraKyNang',
      'eduKetQuaKiemTra',
    ]) {
      await expectCollection(name).not.toExist();
    }
    // The tables the tests point at are untouched.
    await expectCollection('eduLop').toExist();
    await expectCollection('eduHocVien').toExist();
    await expectCollection('eduKyNang').toExist();
  },
});

describeMigration('202612080001_create_edu_diem_danh_nhat_ky', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDiemDanhNhatKy').toExist();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDiemDanhNhatKy').not.toExist();
  },
});

describeMigration('202612080003_create_edu_ngay_nghi', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduNgayNghi').toExist();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduNgayNghi').not.toExist();
  },
});

describeMigration('202612090005_create_edu_dot_thu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDotThu').toExist();
    // One instalment number per package.
    await expectCollection('eduDotThu').toHaveIndex(['goiHocId', 'thuTu'], {
      unique: true,
    });
    await expectCollection('eduGoiHoc').toHaveField('chiaDot', {
      nullable: false,
    });
    await expectCollection('eduThanhToan').toHaveField('tienSach', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDotThu').not.toExist();
    await expectCollection('eduGoiHoc').not.toHaveField('chiaDot');
    await expectCollection('eduThanhToan').not.toHaveField('tienSach');
  },
});

describeMigration('202612090006_edu_goi_hoc_da_thu_truoc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    // Every old package collected nothing before the ledger.
    await expectCollection('eduGoiHoc').toHaveField('daThuTruoc', {
      nullable: false,
    });
    for (const field of ['nhapNoBoiId', 'nhapNoLuc'])
      await expectCollection('eduGoiHoc').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduGoiHoc').toExist();
    await expectCollection('eduGoiHoc').not.toHaveField('daThuTruoc');
  },
});

describeMigration('202612090007_edu_goi_hoc_goi_40', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const field of [
      'soNgayHanNop',
      'hanNopDot2',
      'chuyenGoi20Luc',
      'chuyenGoi20BoiId',
      'quaDaTraoLuc',
      'quaDaTraoBoiId',
    ])
      await expectCollection('eduGoiHoc').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduGoiHoc').toExist();
    await expectCollection('eduGoiHoc').not.toHaveField('soNgayHanNop');
    await expectCollection('eduGoiHoc').not.toHaveField('quaDaTraoLuc');
  },
});

describeMigration('202612110001_create_edu_buoi_hoc_giao_vien', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const field of ['buoiHocId', 'lopId', 'ngay', 'userId', 'vaiTro'])
      await expectCollection('eduBuoiHocGiaoVien').toHaveField(field, {
        nullable: false,
      });
    await expectCollection('eduHoSoGv').toHaveField('thuLaoTroGiang', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHocGiaoVien').not.toExist();
    await expectCollection('eduHoSoGv').not.toHaveField('thuLaoTroGiang');
  },
});

describeMigration('202612110001_create_edu_tuong_tac', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduTuongTac').toExist();
    // The branch is a column of the row (the data scope filters on it); the person it is about may be any of three.
    await expectCollection('eduTuongTac').toHaveField('coSoId', {
      nullable: false,
    });
    for (const field of ['lienHeId', 'phuHuynhId', 'hocVienId', 'externalId'])
      await expectCollection('eduTuongTac').toHaveField(field, {
        nullable: true,
      });
    await expectCollection('eduTuongTac').toHaveIndex(['externalId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduTuongTac').not.toExist();
  },
});

describeMigration('202612110002_edu_so_du_dieu_chinh', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const field of ['loaiDieuChinh', 'lyDoDieuChinh', 'daoNguocId'])
      await expectCollection('eduSoDuNhatKy').toHaveField(field, {
        nullable: true,
      });
    // A row is reversed at most once.
    await expectCollection('eduSoDuNhatKy').toHaveIndex(['daoNguocId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduSoDuNhatKy').toExist();
    await expectCollection('eduSoDuNhatKy').not.toHaveField('daoNguocId');
    await expectCollection('eduSoDuNhatKy').not.toHaveField('lyDoDieuChinh');
  },
});

describeMigration('202612110003_edu_goi_hoc_huy', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const field of ['lyDoHuy', 'huyBoiId', 'huyLuc'])
      await expectCollection('eduGoiHoc').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduGoiHoc').toExist();
    await expectCollection('eduGoiHoc').not.toHaveField('lyDoHuy');
    await expectCollection('eduGoiHoc').not.toHaveField('huyLuc');
  },
});

describeMigration('202612110004_create_edu_cham_cong', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduChamCong').toExist();
    for (const field of ['thang', 'userId', 'soBuoi', 'donGia', 'nguoiGhiId'])
      await expectCollection('eduChamCong').toHaveField(field, {
        nullable: false,
      });
    await expectCollection('eduChamCong').toHaveField('buoiHocId', {
      nullable: true,
    });
    // A manual row is reversed at most once.
    await expectCollection('eduChamCong').toHaveIndex(['daoNguocId'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduChamCong').not.toExist();
  },
});

describeMigration('202612110003_create_edu_hoc_vien_trang_thai', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduHocVienTrangThai').toExist();
    for (const field of [
      'hocVienId',
      'coSoId',
      'denTrangThai',
      'ngay',
      'nguon',
    ])
      await expectCollection('eduHocVienTrangThai').toHaveField(field, {
        nullable: false,
      });
    for (const field of ['tuTrangThai', 'lyDo', 'ghiChu', 'nguoiThucHienId'])
      await expectCollection('eduHocVienTrangThai').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduHocVienTrangThai').not.toExist();
  },
});

describeMigration('202612110006_create_edu_ky_luong', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduKyLuong').toExist();
    await expectCollection('eduKyLuong').toHaveIndex(['thang'], {
      unique: true,
    });
    await expectCollection('eduBacThuong').toHaveIndex(
      ['tuThang', 'tuHocVien'],
      { unique: true },
    );
    // A coach is paid once per period.
    await expectCollection('eduChiLuong').toHaveIndex(['kyLuongId', 'userId'], {
      unique: true,
    });
    await expectCollection('eduChamCong').toHaveField('soCoMat', {
      nullable: true,
    });
    await expectCollection('eduChamCong').toHaveField('thuong', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduKyLuong').not.toExist();
    await expectCollection('eduBacThuong').not.toExist();
    await expectCollection('eduChiLuong').not.toExist();
  },
});

describeMigration('202612110007_create_edu_de_nghi_thu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDeNghiThu').toExist();
    // A bank line is matched to one demand: the code and the transfer note are unique.
    await expectCollection('eduDeNghiThu').toHaveIndex(['ma'], {
      unique: true,
    });
    await expectCollection('eduDeNghiThu').toHaveIndex(['noiDungCk'], {
      unique: true,
    });
    for (const field of ['hocVienId', 'coSoId', 'soTien', 'noiDungCk'])
      await expectCollection('eduDeNghiThu').toHaveField(field, {
        nullable: false,
      });
    for (const field of ['goiHocId', 'thanhToanId', 'hanNop', 'lyDoHuy'])
      await expectCollection('eduDeNghiThu').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDeNghiThu').not.toExist();
  },
});

describeMigration('202612110005_edu_lien_he_nguon', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const field of [
      'nguon',
      'utmSource',
      'utmMedium',
      'utmCampaign',
      'utmContent',
      'trangDich',
      'chapNhanLienHeLuc',
      'phienBanDieuKhoan',
      'khoaTiepNhan',
    ])
      await expectCollection('eduLienHe').toHaveField(field, {
        nullable: true,
      });
    // The sender's key is unique, so a resend cannot make a second contact.
    await expectCollection('eduLienHe').toHaveIndex(['khoaTiepNhan'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLienHe').toExist();
    await expectCollection('eduLienHe').not.toHaveField('khoaTiepNhan');
    await expectCollection('eduLienHe').not.toHaveField('nguon');
  },
});

describeMigration('202612110008_create_edu_bao_luu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBaoLuu').toExist();
    for (const field of [
      'hocVienId',
      'coSoId',
      'ngayBatDau',
      'hanCuoi',
      'soBuoiDongBang',
      'trangThai',
      'lyDo',
    ])
      await expectCollection('eduBaoLuu').toHaveField(field, {
        nullable: false,
      });
    for (const field of ['lopCuId', 'lopMoiId', 'soBuoiMat', 'ngayHocLai'])
      await expectCollection('eduBaoLuu').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBaoLuu').not.toExist();
  },
});

describeMigration('202612110009_create_edu_cho_xep_lop', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduChoXepLop').toExist();
    for (const field of [
      'hocVienId',
      'coSoId',
      'nguon',
      'ngayVaoCho',
      'trangThai',
    ])
      await expectCollection('eduChoXepLop').toHaveField(field, {
        nullable: false,
      });
    for (const field of ['lopId', 'ngayXepLop', 'ghiChu'])
      await expectCollection('eduChoXepLop').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduChoXepLop').not.toExist();
  },
});

describeMigration('202612110010_create_edu_phan_anh', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduPhanAnh').toExist();
    for (const field of ['ma', 'coSoId', 'noiDung', 'mucDo', 'hanXuLy'])
      await expectCollection('eduPhanAnh').toHaveField(field, {
        nullable: false,
      });
    for (const field of [
      'phuHuynhId',
      'hocVienId',
      'nguyenNhan',
      'diemHaiLong',
    ])
      await expectCollection('eduPhanAnh').toHaveField(field, {
        nullable: true,
      });
    await expectCollection('eduPhanAnh').toHaveIndex(['ma'], { unique: true });
    // The care log points at a complaint (the survey of a complaint).
    await expectCollection('eduTuongTac').toHaveField('phanAnhId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduPhanAnh').not.toExist();
    await expectCollection('eduTuongTac').not.toHaveField('phanAnhId');
  },
});

describeMigration('202612110011_create_edu_luat_nhac', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLuatNhac').toExist();
    for (const field of ['loai', 'batDat', 'mocNgay'])
      await expectCollection('eduLuatNhac').toHaveField(field, {
        nullable: false,
      });
    await expectCollection('eduLuatNhac').toHaveField('nguoiNhan', {
      nullable: true,
    });
    await expectCollection('eduLuatNhac').toHaveIndex(['loai'], {
      unique: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLuatNhac').not.toExist();
  },
});

describeMigration('202612110013_create_edu_hoc_thu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduHocThu').toExist();
    for (const field of ['hocVienId', 'lopId', 'coSoId', 'ngay', 'trangThai'])
      await expectCollection('eduHocThu').toHaveField(field, {
        nullable: false,
      });
    await expectCollection('eduHocThu').toHaveField('lienHeId', {
      nullable: true,
    });
    await expectCollection('eduHocThu').toHaveIndex(['hocVienId', 'ngay'], {
      unique: true,
    });
    for (const field of ['hocVienId', 'phuHuynhId', 'chuyenDoiLuc'])
      await expectCollection('eduLienHe').toHaveField(field, {
        nullable: true,
      });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduHocThu').not.toExist();
    await expectCollection('eduLienHe').not.toHaveField('hocVienId');
  },
});

describeMigration('202612110018_create_edu_chien_dich', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduChienDich').toExist();
    await expectCollection('eduChienDich').toHaveIndex(['utmCampaign'], {
      unique: true,
    });
    await expectCollection('eduLienHe').toHaveField('chienDichId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduChienDich').not.toExist();
    await expectCollection('eduLienHe').not.toHaveField('chienDichId');
  },
});

describeMigration('202612110020_edu_gop_trung_phu_huynh', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduGopTrung').toExist();
    await expectCollection('eduGopTrung').toHaveIndex(['khoa'], {
      unique: true,
    });
    await expectCollection('eduPhuHuynh').toHaveField('gopVaoId', {
      nullable: true,
    });
    await expectCollection('eduPhuHuynh').toHaveIndex(['gopVaoId']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduGopTrung').not.toExist();
    await expectCollection('eduPhuHuynh').not.toHaveField('gopVaoId');
    await expectCollection('eduPhuHuynh').not.toHaveField('gopLuc');
  },
});

describeMigration('202612110023_create_edu_bai_tap_co', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBaiTapCo').toExist();
    await expectCollection('eduBaiTapCo').toHaveIndex(
      ['nguoiTaoId', 'nguonMa'],
      { unique: true },
    );
    await expectCollection('eduBaiTapCo').toHaveField('chiaSe', {
      nullable: false,
    });
    await expectCollection('eduBoBaiTap').toExist();
    await expectCollection('eduBoBaiTapMuc').toHaveIndex(
      ['boBaiTapId', 'baiTapCoId'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBoBaiTapMuc').not.toExist();
    await expectCollection('eduBoBaiTap').not.toExist();
    await expectCollection('eduBaiTapCo').not.toExist();
  },
});

describeMigration('202612110028_create_edu_btvn', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBtvn').toExist();
    await expectCollection('eduBtvn').toHaveField('choXemLoiGiai', {
      nullable: false,
    });
    await expectCollection('eduBtvnLink').toHaveIndex(['tokenHash'], {
      unique: true,
    });
    await expectCollection('eduBtvnLuotLam').toHaveIndex(
      ['btvnId', 'hocVienId', 'baiSo'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBtvnLuotLam').not.toExist();
    await expectCollection('eduBtvnLink').not.toExist();
    await expectCollection('eduBtvn').not.toExist();
  },
});

describeMigration('202612110015_create_edu_su_kien', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduSuKien').toExist();
    await expectCollection('eduSuKienDangKy').toExist();
    await expectCollection('eduSuKienDangKy').toHaveIndex(
      ['suKienId', 'khoaTrung'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduSuKien').not.toExist();
    await expectCollection('eduSuKienDangKy').not.toExist();
  },
});

describeMigration('202612110022_edu_nhan_xet_ky_dai', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    // `2026-K10` is eight characters.
    await expectCollection('eduNhanXetThang').toHaveField('thang', {
      length: 8,
      nullable: false,
    });
    // Altering the column keeps the one-comment-per-coach-and-period rule.
    await expectCollection('eduNhanXetThang').toHaveIndex(
      ['hocVienId', 'thang', 'hlvId'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduNhanXetThang').toHaveField('thang', {
      length: 7,
      nullable: false,
    });
  },
});

describeMigration('202612110030_edu_nhan_xet_phat_hanh', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduNhanXetThang').toHaveField('phatHanhLuc', {
      nullable: true,
    });
    await expectCollection('eduNhanXetThang').toHaveField('nguoiPhatHanhId', {
      length: 64,
      nullable: true,
    });
    await expectCollection('eduNhanXetThang').toHaveIndex([
      'trangThai',
      'thang',
    ]);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduNhanXetThang').not.toHaveField('phatHanhLuc');
    await expectCollection('eduNhanXetThang').not.toHaveField(
      'nguoiPhatHanhId',
    );
    await expectCollection('eduNhanXetThang').not.toHaveIndex([
      'trangThai',
      'thang',
    ]);
  },
});

describeMigration('202612110050_create_edu_cong_phu_huynh', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLinkPhuHuynh').toHaveIndex(['tokenHash'], {
      unique: true,
    });
    await expectCollection('eduLinkPhuHuynh').toHaveIndex(['phuHuynhId']);
    await expectCollection('eduPhienPhuHuynh').toHaveIndex(['tokenHash'], {
      unique: true,
    });
    await expectCollection('eduPhienPhuHuynh').toHaveField('linkId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduPhienPhuHuynh').not.toExist();
    await expectCollection('eduLinkPhuHuynh').not.toExist();
  },
});

describeMigration('202612110070_create_edu_yeu_cau_gia_han', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduYeuCauGiaHan').toHaveIndex(['khoaMo'], {
      unique: true,
    });
    await expectCollection('eduYeuCauGiaHan').toHaveIndex([
      'coSoId',
      'trangThai',
    ]);
    await expectCollection('eduYeuCauGiaHan').toHaveField('khoaMo', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduYeuCauGiaHan').not.toExist();
  },
});

describeMigration('202612110090_create_edu_chung_nhan', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduChungNhan').toHaveIndex(['ma'], {
      unique: true,
    });
    await expectCollection('eduChungNhan').toHaveIndex(['lenCapId'], {
      unique: true,
    });
    await expectCollection('eduChungNhan').toHaveIndex(['hocVienId']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduChungNhan').not.toExist();
  },
});

describeMigration('202612110100_edu_bao_luu_ngay_hen_quay_lai', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBaoLuu').toHaveField('ngayHenQuayLai', {
      length: 10,
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBaoLuu').toExist();
  },
});

describeMigration('202612110110_edu_so_quy_co_so_chiu_chi', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduSoQuy').toHaveField('coSoChiuChiId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduSoQuy').toExist();
  },
});

describeMigration('202612110120_create_edu_dang_ky_buoi', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDangKyBuoi').toHaveIndex(
      ['hocVienId', 'lopId', 'ngay', 'gioBatDau'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDangKyBuoi').not.toExist();
  },
});

describeMigration('202612110130_edu_dang_ky_buoi_bao_luc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDangKyBuoi').toHaveField('baoLuc');
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDangKyBuoi').not.toHaveField('baoLuc');
  },
});

describeMigration('202612110140_create_edu_ca_them', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduCaThem').toHaveField('denNgay');
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduCaThem').not.toExist();
  },
});

describeMigration('202612110150_edu_nop_sach_phieu_thu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduNopSach').toHaveField('soPhieu');
    await expectCollection('eduNopSach').toHaveField('trangThai');
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduNopSach').not.toHaveField('soPhieu');
    await expectCollection('eduNopSach').not.toHaveField('trangThai');
  },
});

describeMigration('202612110160_create_edu_diem_thuong', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduSoDiem').toHaveField('daoCuaId');
    await expectCollection('eduMucDiem').toHaveField('diem');
    await expectCollection('eduCoSo').toHaveField('diemThuongTuNgay');
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduSoDiem').not.toExist();
    await expectCollection('eduMucDiem').not.toExist();
    await expectCollection('eduCoSo').not.toHaveField('diemThuongTuNgay');
  },
});

describeMigration('202612110170_create_edu_qua_tang', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduQua').toHaveField('soCon');
    await expectCollection('eduDoiQua').toHaveField('soDiemId');
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduQua').not.toExist();
    await expectCollection('eduDoiQua').not.toExist();
  },
});

describeMigration('202612110180_edu_tu_tao_buoi', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHoc').toHaveField('nguonTao');
    await expectCollection('eduCoSo').toHaveField('tuTaoBuoiTuNgay');
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHoc').not.toHaveField('nguonTao');
    await expectCollection('eduCoSo').not.toHaveField('tuTaoBuoiTuNgay');
  },
});

describeMigration('202612110190_edu_chi_luong_huy', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduChiLuong').toHaveField('trangThai', {
      nullable: false,
    });
    await expectCollection('eduChiLuong').toHaveIndex(
      ['kyLuongId', 'userId', 'lanChi'],
      { unique: true },
    );
    await expectCollection('eduChiLuong').not.toHaveIndex(
      ['kyLuongId', 'userId'],
      { unique: true },
    );
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduChiLuong').not.toHaveField('lanChi');
    await expectCollection('eduChiLuong').toHaveIndex(['kyLuongId', 'userId'], {
      unique: true,
    });
  },
});

describeMigration('202612110200_edu_ky_luong_bo_qua', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduKyLuong').toHaveField('lyDoBoQua', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduKyLuong').not.toHaveField('lyDoBoQua');
  },
});

describeMigration('202612110210_edu_ky_luong_mo_lai', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduKyLuong').toHaveField('moLuc', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduKyLuong').not.toHaveField('moLuc');
  },
});

describeMigration('202612110220_edu_tuong_tac_tai_tuc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduTuongTac').toHaveField('yDinh', {
      nullable: true,
    });
    await expectCollection('eduTuongTac').toHaveField('goiHocId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduTuongTac').not.toHaveField('yDinh');
    await expectCollection('eduTuongTac').not.toHaveField('goiHocId');
  },
});

describeMigration('202612110230_edu_lien_he_gioi_thieu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLienHe').toHaveField('gioiThieuPhuHuynhId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLienHe').not.toHaveField('gioiThieuPhuHuynhId');
  },
});

describeMigration('202612110240_create_edu_khoan_luong', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduKhoanLuong').toExist();
    for (const field of ['thang', 'userId', 'loai', 'soTien'])
      await expectCollection('eduKhoanLuong').toHaveField(field, {
        nullable: false,
      });
    await expectCollection('eduKhoanLuong').toHaveField('daoNguocId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduKhoanLuong').not.toExist();
  },
});

describeMigration('202612110250_create_edu_ung_luong', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const name of ['eduUngLuong', 'eduTruUng'])
      await expectCollection(name).toExist();
    await expectCollection('eduUngLuong').toHaveField('soTien', {
      nullable: false,
    });
    await expectCollection('eduTruUng').toHaveField('chiLuongId', {
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    for (const name of ['eduUngLuong', 'eduTruUng'])
      await expectCollection(name).not.toExist();
  },
});

describeMigration('202612110260_create_edu_dem_quy', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDemQuy').toExist();
    await expectCollection('eduDemQuy').toHaveField('soDem', {
      nullable: false,
    });
    await expectCollection('eduDemQuy').toHaveField('lyDo', { nullable: true });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDemQuy').not.toExist();
  },
});

describeMigration('202612110270_edu_lop_si_so', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLop').toHaveField('siSoToiDa', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLop').toExist();
  },
});

describeMigration('202612110280_create_edu_ton_sach', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduTonSach').toExist();
    await expectCollection('eduPhatSach').toHaveField('trangThai', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduTonSach').not.toExist();
  },
});

describeMigration('202612110290_edu_link_ph_bon_so', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLinkPhuHuynh').toHaveField('soDienThoaiHash', {
      nullable: true,
    });
    await expectCollection('eduLinkPhuHuynh').toHaveField('khoaDen', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLinkPhuHuynh').toExist();
  },
});

describeMigration('202612120001_edu_diem_danh_goi_hoc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduDiemDanh').toHaveField('goiHocId', {
      nullable: true,
    });
    await expectCollection('eduDiemDanh').toHaveIndex(['goiHocId']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduDiemDanh').toExist();
    await expectCollection('eduDiemDanh').not.toHaveField('goiHocId');
    await expectCollection('eduDiemDanh').toHaveIndex(['hocVienId']);
  },
});

describeMigration('202612120010_create_edu_viec', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduViec').toHaveIndex([
      'nguoiDuocGiaoId',
      'trangThai',
    ]);
    await expectCollection('eduViec').toHaveIndex(['nguoiTaoId', 'trangThai']);
    await expectCollection('eduViec').toHaveIndex(['coSoId', 'trangThai']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduViec').not.toExist();
  },
});

describeMigration('202612160010_create_edu_lien_he_lich_su', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLienHeLichSu').toExist();
    await expectCollection('eduLienHeLichSu').toHaveField('lienHeId', {
      nullable: false,
    });
    await expectCollection('eduLienHeLichSu').toHaveIndex(['lienHeId', 'ngay']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLienHeLichSu').not.toExist();
    await expectCollection('eduLienHe').toExist();
  },
});

describeMigration('202612160001_edu_viec_lien_he', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduViec').toHaveField('lienHeId', {
      nullable: true,
    });
    await expectCollection('eduViec').toHaveIndex(['lienHeId']);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduViec').toExist();
    await expectCollection('eduViec').not.toHaveField('lienHeId');
    await expectCollection('eduViec').toHaveIndex(['nguoiTaoId', 'trangThai']);
  },
});

describeMigration('202612120030_edu_co_so_vang_khong_bu', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduCoSo').toHaveField('vangKhongBuTuNgay', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduCoSo').not.toHaveField('vangKhongBuTuNgay');
    await expectCollection('eduCoSo').toHaveField('truVangKhongPhepTuNgay', {
      nullable: true,
    });
  },
});

describeMigration('202612120040_edu_buoi_hoc_bu_sau', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHoc').toHaveField('buSauHan', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduBuoiHoc').toExist();
    await expectCollection('eduBuoiHoc').not.toHaveField('buSauHan');
  },
});

describeMigration('202612120070_create_edu_thu_lao_moc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  // Two coach profiles as they stand before the table exists: one with an assistant rate, one without.
  before: async ({ connection }) => {
    await connection.query
      .insertInto('eduHoSoGv')
      .values([
        {
          userId: 'moc-a',
          tinhTrang: 'dang_lam',
          thuLaoMotBuoi: 150_000,
          thuLaoTroGiang: 60_000,
        },
        { userId: 'moc-b', tinhTrang: 'dang_lam', thuLaoMotBuoi: 0 },
      ])
      .execute();
  },
  up: async ({ connection, expectCollection }) => {
    await expectCollection('eduThuLaoMoc').toHaveIndex(
      ['userId', 'vaiTro', 'ngayApDung'],
      { unique: true },
    );
    await expectCollection('eduThuLaoMoc').toHaveField('nguoiGhiId', {
      nullable: true,
    });
    // The first milestone of each coach is the stored rate from 2027-01-01 (decision "Câu 5"); an assistant rate only
    // when it was set, a main rate of 0 is a rate.
    const rows = await connection.query
      .selectFrom('eduThuLaoMoc')
      .select(['userId', 'vaiTro', 'ngayApDung', 'soTien', 'nguoiGhiId'])
      .orderBy('userId')
      .orderBy('vaiTro')
      .execute();
    expect(
      rows.map((row) => ({
        ...row,
        soTien: Number(row.soTien),
        ngayApDung: String(row.ngayApDung),
      })),
    ).toEqual([
      {
        userId: 'moc-a',
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 150_000,
        nguoiGhiId: null,
      },
      {
        userId: 'moc-a',
        vaiTro: 'tro_giang',
        ngayApDung: '2027-01-01',
        soTien: 60_000,
        nguoiGhiId: null,
      },
      {
        userId: 'moc-b',
        vaiTro: 'chinh',
        ngayApDung: '2027-01-01',
        soTien: 0,
        nguoiGhiId: null,
      },
    ]);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduThuLaoMoc').not.toExist();
    await expectCollection('eduHoSoGv').toHaveField('thuLaoTroGiang', {
      nullable: true,
    });
  },
});

describeMigration('202612120060_create_edu_lop_moc', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduLopMoc').toHaveField('ngayApDung', {
      nullable: false,
    });
    await expectCollection('eduLopMoc').toHaveField('lichSau', {
      nullable: true,
    });
    await expectCollection('eduLopMoc').toHaveIndex([
      'lopId',
      'loai',
      'trangThai',
    ]);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLopMoc').not.toExist();
  },
});

describeMigration('202612120090_create_edu_tai_khoan_gv', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    // One account per coach (E-09).
    await expectCollection('eduTaiKhoanGv').toHaveIndex(['userId'], {
      unique: true,
    });
    await expectCollection('eduTaiKhoanGv').toHaveField('nguoiGhiId', {
      nullable: true,
    });
    const row = {
      userId: 'tk-a',
      maNganHang: '970436',
      soTaiKhoan: '0001112223',
      tenChuTaiKhoan: 'HLV MAU',
      ghiLuc: new Date('2027-01-05T01:00:00.000Z'),
    };
    await connection.query.insertInto('eduTaiKhoanGv').values(row).execute();
    await expect(
      connection.query
        .insertInto('eduTaiKhoanGv')
        .values({ ...row, soTaiKhoan: '0009998887' })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduTaiKhoanGv').not.toExist();
    await expectCollection('eduHoSoGv').toExist();
  },
});

describeMigration('202612120080_create_edu_thu_lao_ba_bac', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    await expectCollection('eduThuLaoLop').toHaveIndex(
      ['userId', 'lopId', 'vaiTro', 'ngayApDung'],
      { unique: true },
    );
    // An empty amount ends a class rate from its day.
    await expectCollection('eduThuLaoLop').toHaveField('soTien', {
      nullable: true,
    });
    await expectCollection('eduThuLaoBuoi').toHaveIndex(
      ['userId', 'buoiHocId', 'vaiTro'],
      { unique: true },
    );
    await expectCollection('eduThuLaoBuoi').toHaveField('lyDo', {
      nullable: false,
    });
    await expectCollection('eduChamCong').toHaveField('bac', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduThuLaoLop').not.toExist();
    await expectCollection('eduThuLaoBuoi').not.toExist();
    await expectCollection('eduChamCong').not.toHaveField('bac');
    await expectCollection('eduThuLaoMoc').toExist();
  },
});

describeMigration('202612120100_edu_lop_thu_lao_day_thay', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    // The substitute switch of E-06 PR2: never empty, off for every class.
    await expectCollection('eduLop').toHaveField('thuLaoDayThayTheoLop', {
      nullable: false,
    });
    await expectCollection('eduChamCong').toHaveField('dayThay', {
      nullable: true,
    });
    // `up` runs twice (apply, roll back, apply again): the second time the class below already exists and gets the
    // column from the migration, so a class made before the switch existed is off too.
    const q = connection.query;
    const existing = await q
      .selectFrom('eduCoSo')
      .select('id')
      .where('ma', '=', 'CS-DT')
      .executeTakeFirst();
    if (!existing) {
      await q
        .insertInto('eduCoSo')
        .values({ ma: 'CS-DT', ten: 'Cơ sở Mẫu' })
        .execute();
      const coSo = await q
        .selectFrom('eduCoSo')
        .select('id')
        .where('ma', '=', 'CS-DT')
        .executeTakeFirstOrThrow();
      await q
        .insertInto('eduLop')
        .values({
          ma: 'L-DT1',
          ten: 'Lớp Mẫu',
          coSoId: coSo.id,
          levelKey: 'tot',
          levelOrder: 1,
        })
        .execute();
    }
    const rows = await q
      .selectFrom('eduLop')
      .select(['thuLaoDayThayTheoLop'])
      .execute();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows)
      expect(Boolean(row.thuLaoDayThayTheoLop)).toBe(false);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('eduLop').not.toHaveField('thuLaoDayThayTheoLop');
    await expectCollection('eduChamCong').not.toHaveField('dayThay');
    await expectCollection('eduChamCong').toHaveField('bac', {
      nullable: true,
    });
  },
});

describeMigration('202612160020_edu_kho_lead', {
  sources: [
    {
      packageName: 'nocoedu-migrations-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const field of ['phuTrachLuc', 'daThaLuc', 'lyDoTha'])
      await expectCollection('eduLienHe').toHaveField(field, {
        nullable: true,
      });
    await expectCollection('eduLienHe').toHaveIndex([
      'coSoId',
      'nguoiPhuTrachId',
    ]);
    await expectCollection('eduCoSo').toHaveField('thuHoiLeadSauNgay', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    for (const field of ['phuTrachLuc', 'daThaLuc', 'lyDoTha'])
      await expectCollection('eduLienHe').not.toHaveField(field);
    await expectCollection('eduLienHe').toHaveField('nguoiPhuTrachId', {
      nullable: true,
    });
    await expectCollection('eduCoSo').not.toHaveField('thuHoiLeadSauNgay');
    await expectCollection('eduCoSo').toExist();
  },
});
