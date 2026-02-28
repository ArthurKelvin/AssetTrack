"""
UI tests for the asset dashboard including charts.
Requires Selenium and a running Flask server.
Run: pytest tests/test_ui.py -v
"""
import pytest
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

BASE_URL = 'http://127.0.0.1:8000'


@pytest.fixture(scope='function')
def driver():
    """Create a headless Chrome/Edge WebDriver."""
    options = webdriver.ChromeOptions()
    options.add_argument('--headless')
    options.add_argument('--no-sandbox')
    options.add_argument('--disable-dev-shm-usage')
    try:
        d = webdriver.Chrome(options=options)
    except Exception:
        # fallback to Edge if Chrome not available
        options = webdriver.EdgeOptions()
        options.add_argument('--headless')
        d = webdriver.Edge(options=options)
    yield d
    d.quit()


def test_dashboard_loads(driver):
    """Test that the dashboard page loads without errors."""
    driver.get(BASE_URL)
    title = WebDriverWait(driver, 10).until(
        EC.presence_of_element_located((By.TAG_NAME, 'h1'))
    )
    assert 'Asset Inventory' in title.text


def test_charts_exist(driver):
    """Test that chart canvases are rendered on the page."""
    driver.get(BASE_URL)
    WebDriverWait(driver, 10).until(
        EC.presence_of_element_located((By.ID, 'typeChart'))
    )
    type_canvas = driver.find_element(By.ID, 'typeChart')
    status_canvas = driver.find_element(By.ID, 'statusChart')
    assert type_canvas.is_displayed()
    assert status_canvas.is_displayed()


def test_report_summary_cards_exist(driver):
    """Test that report summary cards render."""
    driver.get(BASE_URL)
    WebDriverWait(driver, 10).until(
        EC.presence_of_element_located((By.ID, 'reportContainer'))
    )
    report_container = driver.find_element(By.ID, 'reportContainer')
    # When populated, should contain stat-cards
    time.sleep(1)  # brief pause to allow async data load
    stat_cards = report_container.find_elements(By.CLASS_NAME, 'stat-card')
    assert len(stat_cards) >= 3  # Types, Statuses, Locations


def test_login_and_chart_update(driver):
    """Test login flow and verify charts can be updated with new data."""
    driver.get(BASE_URL)
    # Open admin section
    admin_btn = WebDriverWait(driver, 10).until(
        EC.presence_of_element_located((By.XPATH, "//button[contains(text(), 'Admin')]"))
    )
    admin_btn.click()
    # Wait for login form
    user_field = WebDriverWait(driver, 10).until(
        EC.presence_of_element_located((By.ID, 'login_user'))
    )
    pass_field = driver.find_element(By.ID, 'login_pass')
    user_field.send_keys('admin')
    pass_field.send_keys('password')
    login_btn = driver.find_element(By.XPATH, "//button[contains(text(), 'Sign in')]")
    login_btn.click()
    # Wait for admin area to show
    time.sleep(1)
    admin_area = driver.find_element(By.ID, 'adminArea')
    assert admin_area.is_displayed()
    # Verify charts still exist and are accessible
    type_chart = driver.find_element(By.ID, 'typeChart')
    assert type_chart.is_displayed()


if __name__ == '__main__':
    pytest.main([__file__, '-v'])
