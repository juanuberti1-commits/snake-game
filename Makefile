.PHONY: install run clean venv

venv:
	@if [ ! -d "venv" ]; then \
		echo "Creating virtual environment..."; \
		python3 -m venv venv; \
	fi

install: venv
	@echo "Installing dependencies..."
	@. venv/bin/activate && pip install -r requirements.txt

run: install
	@echo "Starting Snake Game server..."
	@echo "Open http://localhost:5001 in your browser"
	@. venv/bin/activate && python app.py

clean:
	@echo "Cleaning up..."
	rm -f snake_scores.db
	rm -rf venv
	find . -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
	find . -type f -name "*.pyc" -delete
	@echo "Clean complete!"
