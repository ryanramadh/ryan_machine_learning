import unittest
from unittest.mock import patch

import pandas as pd
from fastapi import HTTPException

from backend.main import anomaly, augment_demo_data, clean_df, ensure_writes_allowed, kmeans, model_api, summary, tfidf, trends


class CalculationTests(unittest.TestCase):
    def test_next_month_target_is_ordered_and_does_not_fill_gaps_as_negative(self):
        source = pd.DataFrame({
            "unit_code": ["A", "A", "A"],
            "periode": ["2024-04-01", "2024-02-01", "2024-01-01"],
            "n_kerusakan": [3, 0, 2],
        })
        result = clean_df(source)
        self.assertTrue(pd.isna(result.loc[0, "target_breakdown_next_month"]))
        self.assertTrue(pd.isna(result.loc[1, "target_breakdown_next_month"]))
        self.assertEqual(result.loc[2, "target_breakdown_next_month"], 0)
        self.assertTrue(pd.isna(result.loc[1, "n_kerusakan_bulan_depan"]))

    def test_duplicate_unit_month_rows_share_the_aggregated_future_count(self):
        source = pd.DataFrame({
            "unit_code": ["A", "A", "A"],
            "periode": ["2024-01-01", "2024-01-20", "2024-02-01"],
            "n_kerusakan": [1, 3, 2],
        })
        result = clean_df(source)
        self.assertEqual(result.loc[0, "n_kerusakan_bulan_depan"], 2)
        self.assertEqual(result.loc[1, "n_kerusakan_bulan_depan"], 2)
        self.assertEqual(result.loc[0, "target_breakdown_next_month"], 1)

    def test_summary_handles_optional_columns_and_unknown_targets(self):
        source = pd.DataFrame({
            "unit_code": ["A", "A", "B"],
            "total_pakai": [10, 20, 30],
            "n_kerusakan": [1, 0, 2],
            "target_breakdown_next_month": [1, pd.NA, 0],
        })
        with patch("backend.main.load_default", return_value=source):
            result = summary()
            unit_result = summary("A")
        self.assertEqual(result["rows"], 3)
        self.assertEqual(unit_result["rows"], 2)
        self.assertEqual(unit_result["units_list"], ["A"])
        self.assertEqual(unit_result["scored_rows"], 1)
        self.assertEqual(result["breakdown_rows"], 2)
        self.assertEqual(result["breakdown_rate"], 0.5)
        self.assertEqual(result["scored_rows"], 2)
        self.assertEqual(result["anomaly_rows"], 0)

    def test_trends_aggregate_monthly_and_missing_anomalies_as_zero(self):
        source = pd.DataFrame({
            "unit_code": ["A", "A", "A"],
            "periode": ["2024-01-01", "2024-01-19", "2024-02-01"],
            "total_pakai": [10, 20, 5],
            "n_kerusakan": [1, 1, 3],
        })
        with patch("backend.main.load_default", return_value=source):
            result = trends()
        self.assertEqual(result["labels"], ["2024-01", "2024-02"])
        self.assertEqual(result["usage"], [30, 5])
        self.assertEqual(result["damage"], [2, 3])
        self.assertEqual(result["anomalies"], [0, 0])

    def test_model_excludes_missing_labels_and_uses_chronological_holdout(self):
        rows = 120
        source = pd.DataFrame({
            "periode": [f"2024-{month:02d}-01" for month in range(1, 13) for _ in range(10)],
            "total_pakai": list(range(rows)),
            "target_breakdown_next_month": [0, 1] * 60,
        })
        source.loc[[0, 1, 2, 3], "target_breakdown_next_month"] = pd.NA
        source.loc[4, "periode"] = "not-a-period"
        source.loc[5, "target_breakdown_next_month"] = 2
        with patch("backend.main.load_default", return_value=source):
            result = model_api()
        self.assertEqual(result["rows"], 114)
        self.assertEqual(result["excluded_rows"], 6)
        self.assertEqual(result["train_rows"] + result["test_rows"], 114)
        self.assertEqual(result["split_method"], "chronological_holdout")
        self.assertGreater(result["train_rows"], result["test_rows"])
        self.assertTrue(all(0 <= m["accuracy"] <= 1 for m in result["metrics"].values()))

    def test_kmeans_points_use_measured_axes_not_synthetic_positions(self):
        source = pd.DataFrame({
            "unit_code": [f"U{i % 4}" for i in range(16)],
            "periode": [f"2024-{i // 4 + 1:02d}-01" for i in range(16)],
            "total_pakai": list(range(16)),
            "n_kerusakan": [0, 0, 3, 4] * 4,
        })
        with patch("backend.main.load_default", return_value=source):
            result = kmeans(k=2)
        self.assertEqual(len(result["points"]), len(source))
        self.assertEqual(result["points"][0]["usage"], 0)
        self.assertEqual(result["points"][0]["damage"], 0)
        self.assertNotIn("plot_x", result["points"][0])
        self.assertEqual(sum(result["sizes"]), len(source))

    def test_tfidf_uses_only_the_selected_unit_documents(self):
        source = pd.DataFrame({
            "unit_code": ["A", "B"],
            "deskripsi_gabungan": ["hydraulic pump leak", "brake lining wear"],
        })
        with patch("backend.main.load_default", return_value=source):
            result = tfidf(unit="A")
        self.assertEqual(result["documents"], 1)
        self.assertTrue(any(term["term"] == "hydraulic" for term in result["terms"]))
        self.assertFalse(any(term["term"] == "brake" for term in result["terms"]))

    def test_optional_synthetic_augmentation_has_unique_unit_months(self):
        source = pd.DataFrame({
            "unit_code": ["SOURCE"],
            "periode": ["2024-01-01"],
            "n_kerusakan": [0],
            "total_pakai": [10],
        })
        with patch("backend.main.DEMO_AUGMENTATION", True):
            generated, count = augment_demo_data(source)
        self.assertEqual(count, 600)
        self.assertEqual(generated["unit_code"].nunique(), 12)
        self.assertEqual(generated["periode"].nunique(), 60)
        self.assertEqual(generated.groupby(["unit_code", "periode"]).size().max(), 1)

    def test_public_read_only_mode_blocks_write_operations(self):
        with patch("backend.main.READ_ONLY_API", True):
            with self.assertRaises(HTTPException) as context:
                ensure_writes_allowed()
        self.assertEqual(context.exception.status_code, 403)

    def test_anomaly_matrix_is_not_fabricated_without_reference_labels(self):
        source = pd.DataFrame({"total_pakai": range(20), "n_kerusakan": [0, 1] * 10})
        with patch("backend.main.load_default", return_value=source):
            result = anomaly(contamination=0.1)
        self.assertIsNone(result["confusion_matrix"])


if __name__ == "__main__":
    unittest.main()
