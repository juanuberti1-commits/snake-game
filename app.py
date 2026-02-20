from flask import Flask, render_template, jsonify, request
import database

app = Flask(__name__)

# Initialize database on startup
database.init_db()

@app.route('/')
def index():
    """Serve the main game page."""
    return render_template('index.html')

@app.route('/api/scores', methods=['GET'])
def get_scores():
    """Get the top high scores."""
    try:
        scores = database.get_high_scores(limit=10)
        top_score = database.get_top_score()
        return jsonify({
            'success': True,
            'scores': scores,
            'top_score': top_score
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/scores', methods=['POST'])
def submit_score():
    """Submit a new high score."""
    try:
        data = request.get_json()
        player_name = data.get('player_name', 'Anonymous')
        score = data.get('score', 0)

        if database.save_score(player_name, score):
            return jsonify({
                'success': True,
                'message': 'Score saved successfully'
            })
        else:
            return jsonify({
                'success': False,
                'error': 'Failed to save score'
            }), 400
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
