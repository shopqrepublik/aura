"""The museum list costs a fixed number of queries and keeps its counts."""
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import main
from backend.app.catalog import InstitutionNotReadyError, count_catalog_artworks
from backend.app.db import get_db
from backend.app.models import Artwork, ArtworkCatalogMembership, Base, InstitutionProfile, Museum


class MuseumDirectorySpeedTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite+pysqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.queries = []
        event.listen(self.engine, "before_cursor_execute", lambda *args: self.queries.append(args[2]))

        def override():
            with self.Session() as session:
                yield session

        main.app.dependency_overrides[get_db] = override
        self.addCleanup(main.app.dependency_overrides.pop, get_db, None)
        self.client = TestClient(main.app)
        with self.Session() as db:
            self.museum(db, "catalog", artworks=4, universe="ACTIVE_CATALOG", policy="TOP_N_METADATA", visitor_catalog_version="v2")
            for index, (version, active) in enumerate((("v2", True), ("v2", True), ("v2", False), ("v1", True))):
                db.add(ArtworkCatalogMembership(artwork_id=f"catalog-{index}", museum_id="catalog", catalog_version=version, active=active))
            self.museum(db, "whole", artworks=3, universe="INSTITUTION_ARTWORKS", policy="ASSET_VERIFY")
            self.museum(db, "guide", artworks=2, universe="NONE", policy="UNCATALOGED_ONLY")
            self.museum(db, "no-profile", artworks=2)
            self.museum(db, "switched-off", artworks=2, universe="INSTITUTION_ARTWORKS", policy="TOP_N_METADATA", active=False)
            self.museum(db, "no-version", artworks=2, universe="ACTIVE_CATALOG", policy="TOP_N_METADATA")
            self.museum(db, "empty", universe="INSTITUTION_ARTWORKS", policy="TOP_N_METADATA")
            db.commit()

    @staticmethod
    def museum(db, museum_id, artworks=0, universe=None, policy=None, **profile):
        db.add(Museum(id=museum_id, name=museum_id, lat=1, lng=2, active=True))
        db.flush()
        if universe:
            db.add(InstitutionProfile(institution_id=museum_id, candidate_universe=universe, recognition_policy=policy, **profile))
        db.add_all(Artwork(id=f"{museum_id}-{index}", museum_id=museum_id, title_original="T") for index in range(artworks))
        db.flush()

    def listed(self):
        self.queries.clear()
        response = self.client.get("/v1/museums")
        self.assertEqual(response.status_code, 200, response.text)
        return {row["id"]: row["curated_artwork_count"] for row in response.json()}, len(self.queries)

    def test_counts_match_counting_each_museum_on_its_own(self):
        counts, _ = self.listed()
        self.assertEqual(counts, {"catalog": 2, "whole": 3, "guide": 0, "no-profile": 0, "switched-off": 0, "no-version": 0, "empty": 0})
        with self.Session() as db:
            for museum_id, count in counts.items():
                try:
                    self.assertEqual(count, count_catalog_artworks(db, museum_id), museum_id)
                except InstitutionNotReadyError:
                    self.assertEqual(count, 0, museum_id)

    def test_more_museums_do_not_mean_more_queries(self):
        _, before = self.listed()
        with self.Session() as db:
            for index in range(60):
                kind = {"universe": "NONE", "policy": "UNCATALOGED_ONLY"} if index % 2 else {}
                self.museum(db, f"extra-{index}", **kind)
            db.commit()
        counts, after = self.listed()
        self.assertEqual(len(counts), 67)
        self.assertEqual(after, before)
        self.assertLessEqual(after, 6)


if __name__ == "__main__":
    unittest.main()
