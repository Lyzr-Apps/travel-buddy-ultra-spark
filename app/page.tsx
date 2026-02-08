'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { callAIAgent, uploadFiles } from '@/lib/aiAgent'
import {
  Home,
  Package,
  MessageSquare,
  User,
  Plus,
  MapPin,
  Calendar,
  DollarSign,
  Upload,
  Search,
  Star,
  Clock,
  ArrowLeft,
  Send,
  Check,
  Loader2,
  Filter,
  TrendingUp,
  Shield,
  CreditCard,
  ChevronRight,
  Map as MapIcon
} from 'lucide-react'

// Agent IDs
const AGENTS = {
  TRAVELER_MATCHING: '69882fa37524aceee0aa99df',
  COMMUNICATION: '69882fbcab8c2b0ff025870a',
  PAYMENT_COORDINATION: '69882fdc4d38027fdf45ed00',
}

// TypeScript Interfaces from test responses
interface TravelerMatch {
  traveler_id: string
  traveler_name: string
  compatibility_score: number
  route_details: string
  timing_match: string
  capacity_match: string
  ranking_reason: string
}

interface TravelerMatchingResponse {
  matches: TravelerMatch[]
  total_matches: number
  recommendation: string
}

interface CommunicationResponse {
  suggested_message: string
  negotiation_points: string[]
  delivery_terms: {
    pickup_details: string
    dropoff_details: string
    fee_structure: string
    special_instructions: string
    liability_notes: string
  }
  conversation_tips: string[]
  next_steps: string
}

interface PaymentResponse {
  transaction_id: string
  payment_breakdown: {
    total_amount: number
    delivery_fee: number
    platform_fee: number
    traveler_earnings: number
  }
  payment_status: string
  requester_summary: string
  traveler_summary: string
  payment_method: string
  expected_payout_date: string
  receipt_url: string
}

interface DeliveryRequest {
  itemName: string
  description: string
  size: string
  weight: string
  photo?: string
  pickupLocation: string
  pickupLat?: number
  pickupLng?: number
  dropLocation: string
  dropLat?: number
  dropLng?: number
  budget: number
  deadline: string
}

interface ChatMessage {
  id: string
  sender: 'user' | 'traveler'
  message: string
  timestamp: Date
  suggested?: boolean
}

interface ActiveOrder {
  orderId: string
  traveler: TravelerMatch
  request: DeliveryRequest
  agreedPrice: number
  status: 'negotiating' | 'confirmed' | 'in_transit' | 'delivered'
}

type Screen = 'home' | 'create' | 'matches' | 'chat' | 'payment' | 'my-requests' | 'messages' | 'profile'
type Tab = 'home' | 'my-requests' | 'messages' | 'profile'

export default function Home() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('home')
  const [currentTab, setCurrentTab] = useState<Tab>('home')
  const [loading, setLoading] = useState(false)

  // Request state
  const [deliveryRequest, setDeliveryRequest] = useState<DeliveryRequest>({
    itemName: '',
    description: '',
    size: '',
    weight: '',
    pickupLocation: '',
    dropLocation: '',
    budget: 50,
    deadline: '',
  })

  // Matches state
  const [matches, setMatches] = useState<TravelerMatch[]>([])
  const [selectedTraveler, setSelectedTraveler] = useState<TravelerMatch | null>(null)
  const [sortBy, setSortBy] = useState<'score' | 'price' | 'rating'>('score')

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [messageInput, setMessageInput] = useState('')
  const [suggestedMessages, setSuggestedMessages] = useState<string[]>([])

  // Payment state
  const [paymentData, setPaymentData] = useState<PaymentResponse | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'paypal'>('card')
  const [showConfirmation, setShowConfirmation] = useState(false)

  // Active orders
  const [activeOrders, setActiveOrders] = useState<ActiveOrder[]>([])

  // Handle Create Request Form
  const handleRequestChange = (field: keyof DeliveryRequest, value: string | number) => {
    setDeliveryRequest(prev => ({ ...prev, [field]: value }))
  }

  // Upload photo
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setLoading(true)
    try {
      const result = await uploadFiles(file)
      if (result.success && result.asset_ids.length > 0) {
        setDeliveryRequest(prev => ({ ...prev, photo: result.asset_ids[0] }))
      }
    } catch (error) {
      console.error('Upload failed:', error)
    } finally {
      setLoading(false)
    }
  }

  // Find Travelers - Call Matching Agent
  const handleFindTravelers = async () => {
    setLoading(true)
    try {
      const message = `I need to send ${deliveryRequest.itemName} (${deliveryRequest.description}) from ${deliveryRequest.pickupLocation} to ${deliveryRequest.dropLocation} by ${deliveryRequest.deadline}. My budget is $${deliveryRequest.budget}. Size: ${deliveryRequest.size}, Weight: ${deliveryRequest.weight}. Find me suitable travelers.`

      const result = await callAIAgent(message, AGENTS.TRAVELER_MATCHING)

      if (result.success && result.response.status === 'success') {
        const data = result.response.result as TravelerMatchingResponse
        setMatches(data.matches || [])
        setCurrentScreen('matches')
      }
    } catch (error) {
      console.error('Error finding travelers:', error)
    } finally {
      setLoading(false)
    }
  }

  // Connect with Traveler
  const handleConnect = (traveler: TravelerMatch) => {
    setSelectedTraveler(traveler)
    setChatMessages([
      {
        id: '1',
        sender: 'traveler',
        message: `Hi! I'm ${traveler.traveler_name}. I saw your delivery request and I'm interested!`,
        timestamp: new Date(),
      }
    ])
    setCurrentScreen('chat')

    // Get initial conversation suggestions
    getSuggestedMessage('initial')
  }

  // Get suggested messages from Communication Agent
  const getSuggestedMessage = async (context: string) => {
    try {
      const message = `I'd like to negotiate the delivery price for my package. The traveler quoted $60 but my budget is $${deliveryRequest.budget}. Help me draft a message.`

      const result = await callAIAgent(message, AGENTS.COMMUNICATION)

      if (result.success && result.response.status === 'success') {
        // Parse JSON from code block if needed
        let data = result.response.result as CommunicationResponse

        // Handle wrapped JSON response
        if (result.response.result.raw_text) {
          const jsonMatch = result.response.result.raw_text.match(/```json\n([\s\S]*?)\n```/)
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[1])
            data = parsed.result
          }
        }

        if (data.suggested_message) {
          setSuggestedMessages([data.suggested_message])
        }
      }
    } catch (error) {
      console.error('Error getting suggestions:', error)
    }
  }

  // Send message
  const handleSendMessage = (message: string) => {
    if (!message.trim()) return

    const newMessage: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      message: message,
      timestamp: new Date(),
    }

    setChatMessages(prev => [...prev, newMessage])
    setMessageInput('')

    // Simulate traveler response
    setTimeout(() => {
      const response: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'traveler',
        message: `That sounds reasonable! Let me check my schedule and get back to you.`,
        timestamp: new Date(),
      }
      setChatMessages(prev => [...prev, response])
    }, 2000)
  }

  // Create Order and process payment
  const handleCreateOrder = async () => {
    if (!selectedTraveler) return

    setLoading(true)
    try {
      const message = `Process payment for delivery order: ${deliveryRequest.itemName} from ${deliveryRequest.pickupLocation} to ${deliveryRequest.dropLocation}, agreed price $${deliveryRequest.budget}, delivery date ${deliveryRequest.deadline}.`

      const result = await callAIAgent(message, AGENTS.PAYMENT_COORDINATION)

      if (result.success && result.response.status === 'success') {
        const data = result.response.result as PaymentResponse
        setPaymentData(data)
        setCurrentScreen('payment')
      }
    } catch (error) {
      console.error('Error creating order:', error)
    } finally {
      setLoading(false)
    }
  }

  // Confirm Payment
  const handleConfirmPayment = () => {
    if (!selectedTraveler || !paymentData) return

    const newOrder: ActiveOrder = {
      orderId: paymentData.transaction_id,
      traveler: selectedTraveler,
      request: deliveryRequest,
      agreedPrice: deliveryRequest.budget,
      status: 'confirmed',
    }

    setActiveOrders(prev => [...prev, newOrder])
    setShowConfirmation(true)

    // Reset after confirmation
    setTimeout(() => {
      setShowConfirmation(false)
      setCurrentScreen('home')
      setCurrentTab('home')

      // Reset states
      setDeliveryRequest({
        itemName: '',
        description: '',
        size: '',
        weight: '',
        pickupLocation: '',
        dropLocation: '',
        budget: 50,
        deadline: '',
      })
      setMatches([])
      setSelectedTraveler(null)
      setChatMessages([])
      setPaymentData(null)
    }, 3000)
  }

  // Mock data for dashboard
  const nearbyTravelers = [
    { id: '1', name: 'Maria G.', route: 'NYC → Boston', rating: 4.9, trips: 124 },
    { id: '2', name: 'James L.', route: 'LA → SF', rating: 4.8, trips: 98 },
    { id: '3', name: 'Sara M.', route: 'Chicago → Detroit', rating: 4.7, trips: 87 },
  ]

  // Render screens based on current state
  const renderScreen = () => {
    switch (currentScreen) {
      case 'home':
        return <HomeScreen />
      case 'create':
        return <CreateRequestScreen />
      case 'matches':
        return <MatchesScreen />
      case 'chat':
        return <ChatScreen />
      case 'payment':
        return <PaymentScreen />
      case 'my-requests':
        return <MyRequestsScreen />
      case 'messages':
        return <MessagesScreen />
      case 'profile':
        return <ProfileScreen />
      default:
        return <HomeScreen />
    }
  }

  // Home Dashboard Screen
  function HomeScreen() {
    return (
      <div className="min-h-screen pb-24">
        {/* Header */}
        <div className="p-6 pb-4">
          <h1 className="text-3xl font-bold text-foreground mb-1">TravelDeliver</h1>
          <p className="text-muted-foreground">Send packages with travelers</p>
        </div>

        {/* Map Preview */}
        <div className="px-6 mb-6">
          <Card className="glass-card border-border overflow-hidden">
            <div className="h-48 bg-gradient-to-br from-primary/20 to-accent/20 relative flex items-center justify-center">
              <MapIcon className="w-16 h-16 text-primary/40" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <MapPin className="w-8 h-8 text-primary mx-auto mb-2" />
                  <p className="text-sm font-medium text-foreground">Nearby Travelers</p>
                  <p className="text-xs text-muted-foreground">{nearbyTravelers.length} active in your area</p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Traveler Carousel */}
        <div className="px-6 mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-foreground">Available Travelers</h2>
            <Button variant="ghost" size="sm" className="text-primary">
              View All
            </Button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-6 px-6 scrollbar-hide">
            {nearbyTravelers.map((traveler) => (
              <Card key={traveler.id} className="glass-card min-w-[160px] border-border">
                <CardContent className="p-4">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-accent mb-2 flex items-center justify-center text-white font-bold">
                    {traveler.name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <p className="font-semibold text-sm mb-1">{traveler.name}</p>
                  <p className="text-xs text-muted-foreground mb-2">{traveler.route}</p>
                  <div className="flex items-center gap-1 text-xs">
                    <Star className="w-3 h-3 fill-accent text-accent" />
                    <span className="font-medium">{traveler.rating}</span>
                    <span className="text-muted-foreground">({traveler.trips})</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Active Requests Feed */}
        <div className="px-6 mb-6">
          <h2 className="text-lg font-semibold text-foreground mb-3">Active Requests</h2>
          {activeOrders.length === 0 ? (
            <Card className="glass-card border-border">
              <CardContent className="p-6 text-center">
                <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No active requests</p>
                <p className="text-xs text-muted-foreground mt-1">Create your first delivery request</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {activeOrders.map((order) => (
                <Card key={order.orderId} className="glass-card border-border">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <p className="font-semibold text-sm mb-1">{order.request.itemName}</p>
                        <p className="text-xs text-muted-foreground">{order.traveler.traveler_name}</p>
                      </div>
                      <div className="px-2 py-1 rounded-full bg-accent/10 text-accent text-xs font-medium">
                        {order.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                      <MapPin className="w-3 h-3" />
                      <span>{order.request.pickupLocation} → {order.request.dropLocation}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 text-xs">
                        <DollarSign className="w-3 h-3" />
                        <span className="font-semibold">${order.agreedPrice}</span>
                      </div>
                      <Button size="sm" variant="ghost" className="h-7 text-xs">
                        Track
                        <ChevronRight className="w-3 h-3 ml-1" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* FAB Button */}
        <button
          onClick={() => setCurrentScreen('create')}
          className="fixed bottom-24 right-6 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:scale-105 transition-transform z-10"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
    )
  }

  // Create Request Screen
  function CreateRequestScreen() {
    return (
      <div className="min-h-screen pb-24">
        {/* Header */}
        <div className="p-6 pb-4 flex items-center gap-3">
          <button onClick={() => setCurrentScreen('home')} className="p-2 hover:bg-muted rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-bold text-foreground">Create Request</h1>
        </div>

        <div className="px-6 space-y-4">
          {/* Item Details */}
          <Card className="glass-card border-border">
            <CardHeader>
              <CardTitle className="text-base">Item Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-sm font-medium mb-1 block">Item Name</label>
                <Input
                  placeholder="e.g., Birthday Gift"
                  value={deliveryRequest.itemName}
                  onChange={(e) => handleRequestChange('itemName', e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Description</label>
                <Input
                  placeholder="Brief description"
                  value={deliveryRequest.description}
                  onChange={(e) => handleRequestChange('description', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium mb-1 block">Size</label>
                  <Input
                    placeholder="e.g., Small"
                    value={deliveryRequest.size}
                    onChange={(e) => handleRequestChange('size', e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Weight</label>
                  <Input
                    placeholder="e.g., 2kg"
                    value={deliveryRequest.weight}
                    onChange={(e) => handleRequestChange('weight', e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Photo (Optional)</label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="flex-1"
                  />
                  {deliveryRequest.photo && <Check className="w-5 h-5 text-accent" />}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Locations */}
          <Card className="glass-card border-border">
            <CardHeader>
              <CardTitle className="text-base">Locations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-sm font-medium mb-1 block flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-primary" />
                  Pickup Location
                </label>
                <Input
                  placeholder="e.g., New York, NY"
                  value={deliveryRequest.pickupLocation}
                  onChange={(e) => handleRequestChange('pickupLocation', e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-accent" />
                  Drop Location
                </label>
                <Input
                  placeholder="e.g., Boston, MA"
                  value={deliveryRequest.dropLocation}
                  onChange={(e) => handleRequestChange('dropLocation', e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          {/* Budget & Timeline */}
          <Card className="glass-card border-border">
            <CardHeader>
              <CardTitle className="text-base">Budget & Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-sm font-medium mb-1 block">Budget: ${deliveryRequest.budget}</label>
                <input
                  type="range"
                  min="10"
                  max="200"
                  value={deliveryRequest.budget}
                  onChange={(e) => handleRequestChange('budget', parseInt(e.target.value))}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-muted-foreground mt-1">
                  <span>$10</span>
                  <span>$200</span>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  Delivery Deadline
                </label>
                <Input
                  type="date"
                  value={deliveryRequest.deadline}
                  onChange={(e) => handleRequestChange('deadline', e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          {/* Find Travelers Button */}
          <Button
            onClick={handleFindTravelers}
            disabled={loading || !deliveryRequest.itemName || !deliveryRequest.pickupLocation || !deliveryRequest.dropLocation}
            className="w-full h-12 text-base font-semibold"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Finding Travelers...
              </>
            ) : (
              <>
                <Search className="w-5 h-5 mr-2" />
                Find Travelers
              </>
            )}
          </Button>
        </div>
      </div>
    )
  }

  // Matches Screen
  function MatchesScreen() {
    const sortedMatches = [...matches].sort((a, b) => {
      if (sortBy === 'score') return b.compatibility_score - a.compatibility_score
      return a.traveler_name.localeCompare(b.traveler_name)
    })

    return (
      <div className="min-h-screen pb-24">
        {/* Header */}
        <div className="p-6 pb-4 flex items-center gap-3">
          <button onClick={() => setCurrentScreen('create')} className="p-2 hover:bg-muted rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-foreground">Traveler Matches</h1>
            <p className="text-sm text-muted-foreground">{matches.length} travelers found</p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-6 mb-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <Button
              variant={sortBy === 'score' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSortBy('score')}
              className="whitespace-nowrap"
            >
              <TrendingUp className="w-4 h-4 mr-1" />
              Best Match
            </Button>
            <Button
              variant={sortBy === 'price' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSortBy('price')}
              className="whitespace-nowrap"
            >
              <DollarSign className="w-4 h-4 mr-1" />
              Price
            </Button>
            <Button
              variant={sortBy === 'rating' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSortBy('rating')}
              className="whitespace-nowrap"
            >
              <Star className="w-4 h-4 mr-1" />
              Rating
            </Button>
          </div>
        </div>

        {/* Traveler Cards */}
        <div className="px-6 space-y-4">
          {sortedMatches.map((traveler) => (
            <Card key={traveler.traveler_id} className="glass-card border-border">
              <CardContent className="p-5">
                <div className="flex items-start gap-4 mb-4">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white font-bold text-xl">
                    {traveler.traveler_name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="font-semibold text-lg">{traveler.traveler_name}</h3>
                      <div className="px-2 py-1 rounded-full bg-accent/10 text-accent text-xs font-bold">
                        {traveler.compatibility_score}%
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mb-2">
                      <Star className="w-4 h-4 fill-accent text-accent" />
                      <span className="text-sm font-medium">4.{Math.floor(Math.random() * 3 + 7)}</span>
                      <span className="text-xs text-muted-foreground ml-1">(50+ trips)</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 mb-4">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <p className="text-sm text-foreground">{traveler.route_details}</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <p className="text-sm text-foreground">{traveler.timing_match}</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Package className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <p className="text-sm text-foreground">{traveler.capacity_match}</p>
                  </div>
                </div>

                <div className="bg-muted/50 rounded-lg p-3 mb-4">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {traveler.ranking_reason}
                  </p>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <DollarSign className="w-5 h-5 text-foreground" />
                    <span className="text-2xl font-bold text-foreground">${deliveryRequest.budget - 10} - ${deliveryRequest.budget + 10}</span>
                  </div>
                  <Button onClick={() => handleConnect(traveler)}>
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Connect
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  // Chat Screen
  function ChatScreen() {
    if (!selectedTraveler) return null

    return (
      <div className="min-h-screen pb-24 flex flex-col">
        {/* Header */}
        <div className="p-6 pb-4 flex items-center gap-3 glass-dark border-b border-border">
          <button onClick={() => setCurrentScreen('matches')} className="p-2 hover:bg-muted rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white font-bold">
            {selectedTraveler.traveler_name.split(' ').map(n => n[0]).join('')}
          </div>
          <div className="flex-1">
            <h1 className="font-semibold">{selectedTraveler.traveler_name}</h1>
            <p className="text-xs text-muted-foreground">Active now</p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 ${
                  msg.sender === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'glass-card border-border'
                }`}
              >
                <p className="text-sm">{msg.message}</p>
                <p className={`text-xs mt-1 ${msg.sender === 'user' ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                  {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Actions */}
        {suggestedMessages.length > 0 && (
          <div className="px-6 pb-3">
            <p className="text-xs text-muted-foreground mb-2">Suggested:</p>
            <div className="space-y-2">
              {suggestedMessages.map((msg, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(msg)}
                  className="w-full text-left px-4 py-2 rounded-lg glass-card border-border text-sm hover:bg-muted/50 transition-colors"
                >
                  {msg}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Create Order Button */}
        <div className="px-6 pb-3">
          <Button onClick={handleCreateOrder} className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Check className="w-4 h-4 mr-2" />
                Create Order
              </>
            )}
          </Button>
        </div>

        {/* Message Input */}
        <div className="p-6 pt-3 glass-dark border-t border-border">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Type a message..."
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage(messageInput)}
              className="flex-1"
            />
            <Button size="icon" onClick={() => handleSendMessage(messageInput)}>
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // Payment Screen
  function PaymentScreen() {
    if (!paymentData || !selectedTraveler) return null

    return (
      <div className="min-h-screen pb-24">
        {/* Header */}
        <div className="p-6 pb-4 flex items-center gap-3">
          <button onClick={() => setCurrentScreen('chat')} className="p-2 hover:bg-muted rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-bold text-foreground">Payment & Confirmation</h1>
        </div>

        <div className="px-6 space-y-4">
          {/* Order Summary */}
          <Card className="glass-card border-border">
            <CardHeader>
              <CardTitle className="text-base">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Item</span>
                <span className="text-sm font-medium">{deliveryRequest.itemName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Traveler</span>
                <span className="text-sm font-medium">{selectedTraveler.traveler_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Route</span>
                <span className="text-sm font-medium text-right max-w-[60%]">
                  {deliveryRequest.pickupLocation} → {deliveryRequest.dropLocation}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Delivery Date</span>
                <span className="text-sm font-medium">{deliveryRequest.deadline}</span>
              </div>
              <div className="border-t pt-3 mt-3">
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-muted-foreground">Delivery Fee</span>
                  <span className="text-sm font-medium">${paymentData.payment_breakdown.delivery_fee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-muted-foreground">Platform Fee</span>
                  <span className="text-sm font-medium">${paymentData.payment_breakdown.platform_fee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="font-semibold">Total Amount</span>
                  <span className="text-xl font-bold text-primary">${paymentData.payment_breakdown.total_amount.toFixed(2)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Method */}
          <Card className="glass-card border-border">
            <CardHeader>
              <CardTitle className="text-base">Payment Method</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <button
                onClick={() => setPaymentMethod('card')}
                className={`w-full p-4 rounded-lg border-2 flex items-center gap-3 transition-colors ${
                  paymentMethod === 'card' ? 'border-primary bg-primary/5' : 'border-border glass-card'
                }`}
              >
                <CreditCard className="w-5 h-5" />
                <div className="flex-1 text-left">
                  <p className="font-medium text-sm">Credit / Debit Card</p>
                  <p className="text-xs text-muted-foreground">Visa, Mastercard, Amex</p>
                </div>
                {paymentMethod === 'card' && <Check className="w-5 h-5 text-primary" />}
              </button>
              <button
                onClick={() => setPaymentMethod('paypal')}
                className={`w-full p-4 rounded-lg border-2 flex items-center gap-3 transition-colors ${
                  paymentMethod === 'paypal' ? 'border-primary bg-primary/5' : 'border-border glass-card'
                }`}
              >
                <DollarSign className="w-5 h-5" />
                <div className="flex-1 text-left">
                  <p className="font-medium text-sm">PayPal</p>
                  <p className="text-xs text-muted-foreground">Fast & secure</p>
                </div>
                {paymentMethod === 'paypal' && <Check className="w-5 h-5 text-primary" />}
              </button>
            </CardContent>
          </Card>

          {/* Security Notice */}
          <Card className="glass-card border-border border-accent/30 bg-accent/5">
            <CardContent className="p-4 flex items-start gap-3">
              <Shield className="w-5 h-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium mb-1">Secure Payment</p>
                <p className="text-xs text-muted-foreground">
                  Your payment is held securely until delivery is confirmed. The traveler will receive payment after successful delivery.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Summary */}
          <div className="bg-muted/50 rounded-lg p-4">
            <p className="text-sm leading-relaxed text-foreground">
              {paymentData.requester_summary}
            </p>
          </div>

          {/* Confirm Button */}
          <Button onClick={handleConfirmPayment} className="w-full h-12 text-base font-semibold">
            <CreditCard className="w-5 h-5 mr-2" />
            Confirm & Pay ${paymentData.payment_breakdown.total_amount.toFixed(2)}
          </Button>
        </div>

        {/* Confirmation Modal */}
        {showConfirmation && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-6 z-50">
            <Card className="glass-dark border-border max-w-sm w-full">
              <CardContent className="p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-4">
                  <Check className="w-8 h-8 text-accent" />
                </div>
                <h2 className="text-xl font-bold mb-2">Payment Confirmed!</h2>
                <p className="text-sm text-muted-foreground mb-4">
                  Your delivery request has been confirmed. You can track the delivery progress in your orders.
                </p>
                <p className="text-xs text-muted-foreground">
                  Transaction ID: {paymentData.transaction_id}
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    )
  }

  // My Requests Screen
  function MyRequestsScreen() {
    return (
      <div className="min-h-screen pb-24">
        <div className="p-6">
          <h1 className="text-2xl font-bold text-foreground mb-6">My Requests</h1>
          {activeOrders.length === 0 ? (
            <Card className="glass-card border-border">
              <CardContent className="p-8 text-center">
                <Package className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">No active requests</p>
                <Button onClick={() => { setCurrentScreen('create'); setCurrentTab('home'); }}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Request
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {activeOrders.map((order) => (
                <Card key={order.orderId} className="glass-card border-border">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-semibold">{order.request.itemName}</h3>
                      <div className="px-3 py-1 rounded-full bg-accent/10 text-accent text-xs font-medium">
                        {order.status}
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">{order.traveler.traveler_name}</p>
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-primary" />
                        <span>{order.request.pickupLocation} → {order.request.dropLocation}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-accent" />
                        <span>{order.request.deadline}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-foreground" />
                        <span className="font-semibold">${order.agreedPrice}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Messages Screen
  function MessagesScreen() {
    return (
      <div className="min-h-screen pb-24">
        <div className="p-6">
          <h1 className="text-2xl font-bold text-foreground mb-6">Messages</h1>
          <Card className="glass-card border-border">
            <CardContent className="p-8 text-center">
              <MessageSquare className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No messages yet</p>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // Profile Screen
  function ProfileScreen() {
    return (
      <div className="min-h-screen pb-24">
        <div className="p-6">
          <h1 className="text-2xl font-bold text-foreground mb-6">Profile</h1>
          <Card className="glass-card border-border mb-4">
            <CardContent className="p-6 text-center">
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary to-accent mx-auto mb-4 flex items-center justify-center text-white font-bold text-2xl">
                JD
              </div>
              <h2 className="text-xl font-bold mb-1">John Doe</h2>
              <p className="text-sm text-muted-foreground">john.doe@example.com</p>
            </CardContent>
          </Card>
          <Card className="glass-card border-border">
            <CardContent className="p-4 space-y-2">
              <button className="w-full p-3 text-left rounded-lg hover:bg-muted/50 transition-colors">
                <p className="font-medium text-sm">Account Settings</p>
              </button>
              <button className="w-full p-3 text-left rounded-lg hover:bg-muted/50 transition-colors">
                <p className="font-medium text-sm">Payment Methods</p>
              </button>
              <button className="w-full p-3 text-left rounded-lg hover:bg-muted/50 transition-colors">
                <p className="font-medium text-sm">Help & Support</p>
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      {/* Main Content */}
      <main className="pb-20">
        {renderScreen()}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 glass-dark border-t border-border z-50">
        <div className="flex items-center justify-around h-20 px-4">
          <button
            onClick={() => { setCurrentScreen('home'); setCurrentTab('home'); }}
            className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-colors ${
              currentTab === 'home' ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            <Home className="w-6 h-6" />
            <span className="text-xs font-medium">Home</span>
          </button>
          <button
            onClick={() => { setCurrentScreen('my-requests'); setCurrentTab('my-requests'); }}
            className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-colors ${
              currentTab === 'my-requests' ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            <Package className="w-6 h-6" />
            <span className="text-xs font-medium">Requests</span>
          </button>
          <button
            onClick={() => { setCurrentScreen('messages'); setCurrentTab('messages'); }}
            className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-colors ${
              currentTab === 'messages' ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            <MessageSquare className="w-6 h-6" />
            <span className="text-xs font-medium">Messages</span>
          </button>
          <button
            onClick={() => { setCurrentScreen('profile'); setCurrentTab('profile'); }}
            className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-colors ${
              currentTab === 'profile' ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            <User className="w-6 h-6" />
            <span className="text-xs font-medium">Profile</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
